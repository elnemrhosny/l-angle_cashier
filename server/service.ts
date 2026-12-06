import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { z } from 'zod';
import { initialProducts, initialSettings } from '../src/shared/catalog.ts';
import { categories, defaultChoices, parisDay, shiftDay } from '../src/shared/model.ts';
import type {
  Product,
  Settings,
  Order,
  PrintJob,
  Report,
  Refund,
  Bootstrap,
} from '../src/shared/model.ts';
import {
  orderSchema,
  productSchema,
  reportSchema,
  settingsSchema,
} from '../src/shared/validation.ts';
import { insist, priceLine } from './domain.ts';
import { receipt } from './receipts.ts';
import { reportPdf } from './reports.ts';
interface Session {
  until: number;
  last: number;
}
export class Service {
  db: DatabaseSync;
  sessions = new Map<string, Session>();
  private failures = 0;
  private lockedUntil = 0;
  constructor(
    path: string,
    private now = () => new Date(),
  ) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
    this.db.exec(`CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS products(id TEXT PRIMARY KEY,data TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY AUTOINCREMENT,request_id TEXT UNIQUE NOT NULL,request_hash TEXT NOT NULL,day TEXT NOT NULL,data TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS print_jobs(id INTEGER PRIMARY KEY AUTOINCREMENT,order_id INTEGER NOT NULL REFERENCES orders(id),data TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS refunds(id INTEGER PRIMARY KEY AUTOINCREMENT,order_id INTEGER NOT NULL REFERENCES orders(id),request_id TEXT UNIQUE NOT NULL,day TEXT NOT NULL,data TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,created_at TEXT NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,data TEXT NOT NULL);
   CREATE INDEX IF NOT EXISTS orders_day ON orders(day); CREATE INDEX IF NOT EXISTS refunds_day ON refunds(day);`);
    if (!this.meta('schema'))
      this.transaction(() => {
        for (const p of initialProducts)
          this.db.prepare('INSERT INTO products VALUES(?,?)').run(p.id, JSON.stringify(p));
        this.setMeta('settings', initialSettings);
        this.setMeta('schema', 1);
      });
    // Upgrade older cashier databases to the current published menu once.
    // Order rows contain their own item and price snapshots, so sales history is preserved.
    if (Number(this.meta('catalog_version') ?? 0) < 2)
      this.transaction(() => {
        const upsert = this.db.prepare(
          'INSERT INTO products VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',
        );
        for (const p of initialProducts) upsert.run(p.id, JSON.stringify(p));
        this.setMeta('catalog_version', 2);
      });
  }
  close() {
    this.db.close();
  }
  meta(key: string): unknown {
    const row = this.db.prepare('SELECT value FROM meta WHERE key=?').get(key);
    return row ? JSON.parse(row.value as string) : null;
  }
  setMeta(key: string, value: unknown) {
    this.db
      .prepare('INSERT INTO meta VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
      .run(key, JSON.stringify(value));
  }
  products(): Product[] {
    return this.db
      .prepare('SELECT data FROM products')
      .all()
      .map((r) => JSON.parse(r.data as string));
  }
  settings(): Settings {
    return this.meta('settings') as Settings;
  }
  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  isAdmin(session: string) {
    return (this.sessions.get(session)?.until ?? 0) > this.now().getTime();
  }
  private admin(session: string) {
    insist(this.isAdmin(session), 'Authentification administrateur requise.');
  }
  private audit(session: string, action: string, data: unknown) {
    this.db
      .prepare('INSERT INTO audit(created_at,actor,action,data) VALUES(?,?,?,?)')
      .run(
        this.now().toISOString(),
        this.isAdmin(session) ? 'admin' : 'caisse',
        action,
        JSON.stringify(data),
      );
  }
  private allOrders(): Order[] {
    return this.db
      .prepare('SELECT data FROM orders ORDER BY id DESC')
      .all()
      .map((r) => JSON.parse(r.data as string));
  }
  private order(id: number, session: string): Order {
    const row = this.db.prepare('SELECT data FROM orders WHERE id=?').get(id);
    insist(row, 'Commande introuvable.');
    const o = JSON.parse(row.data as string) as Order;
    insist(
      this.isAdmin(session) || o.day >= shiftDay(parisDay(this.now()), -6),
      'Accès limité aux sept derniers jours.',
    );
    return o;
  }
  private save(o: Order) {
    this.db.prepare('UPDATE orders SET data=? WHERE id=?').run(JSON.stringify(o), o.id);
  }
  private print(
    o: Order,
    type: 'customer' | 'kitchen' | 'refund',
    duplicate = false,
    text?: string,
  ) {
    const job: Omit<PrintJob, 'id'> = {
      orderId: o.id,
      type,
      status: 'simulated',
      createdAt: this.now().toISOString(),
      duplicate,
      text: text ?? receipt(o, type === 'kitchen' ? 'kitchen' : 'customer', duplicate),
    };
    this.db
      .prepare('INSERT INTO print_jobs(order_id,data) VALUES(?,?)')
      .run(o.id, JSON.stringify(job));
  }
  private getReport(input: unknown, session: string): Report {
    const f = reportSchema.parse(input);
    const today = parisDay(this.now());
    insist(f.from <= f.to && f.to <= today, 'Période de rapport invalide.');
    insist(
      this.isAdmin(session) || f.from >= shiftDay(today, -6),
      'Accès limité aux sept derniers jours.',
    );
    insist(
      (new Date(f.to).getTime() - new Date(f.from).getTime()) / 86400000 <= 3660,
      'La période est trop longue.',
    );
    const orders = this.allOrders().filter(
      (o) =>
        o.day >= f.from &&
        o.day <= f.to &&
        (f.method === 'all' || o.method === f.method) &&
        (f.channel === 'all' || o.channel === f.channel),
    );
    const matching = (o: Order) =>
      (f.method === 'all' || o.method === f.method) &&
      (f.channel === 'all' || o.channel === f.channel);
    const all = new Map(this.allOrders().map((o) => [o.id, o]));
    const refunds = this.db
      .prepare('SELECT data FROM refunds WHERE day>=? AND day<=?')
      .all(f.from, f.to)
      .map((r) => JSON.parse(r.data as string) as Refund)
      .filter((r) => {
        const o = all.get(r.orderId);
        return o && matching(o);
      });
    const sum = (a: Order[]) => a.reduce((s, o) => s + o.total, 0);
    const sales = sum(orders),
      paid = orders.filter((o) => o.paymentStatus === 'paid');
    const days = [];
    for (let day = f.from; day <= f.to; day = shiftDay(day, 1))
      days.push({
        day,
        sales: sum(orders.filter((o) => o.day === day)),
        collected: sum(paid.filter((o) => o.day === day)),
        refunds: refunds.filter((r) => r.day === day).reduce((s, r) => s + r.amount, 0),
      });
    return {
      filters: f,
      sales,
      collected: sum(paid),
      refunds: refunds.reduce((s, r) => s + r.amount, 0),
      unpaid: sum(orders.filter((o) => o.paymentStatus === 'unpaid')),
      count: orders.length,
      average: orders.length ? Math.round(sales / orders.length) : 0,
      cash: sum(paid.filter((o) => o.method === 'cash')),
      card: sum(paid.filter((o) => o.method === 'card')),
      days,
      orders,
    };
  }
  async call(method: string, input: unknown, session = 'desktop'): Promise<unknown> {
    const current = this.sessions.get(session);
    if (method !== 'bootstrap' && current && current.until > this.now().getTime())
      current.until = this.now().getTime() + 10 * 60000;
    try {
      switch (method) {
        case 'bootstrap':
          return {
            products: this.products(),
            settings: this.settings(),
            adminReady: Boolean(this.meta('admin')),
            isAdmin: this.isAdmin(session),
            today: parisDay(this.now()),
            cutoff: shiftDay(parisDay(this.now()), -6),
            hardware: 'simulation',
          } satisfies Bootstrap;
        case 'admin.login':
        case 'admin.setup': {
          const { password } = z
            .object({ password: z.string().min(10, 'Utilisez au moins 10 caractères.').max(200) })
            .parse(input);
          insist(
            this.now().getTime() >= this.lockedUntil,
            'Trop de tentatives. Réessayez dans une minute.',
          );
          const saved = this.meta('admin') as { salt: string; hash: string } | null;
          if (method === 'admin.setup') {
            insist(!saved, 'Le compte administrateur existe déjà.');
            const salt = randomBytes(16).toString('hex');
            this.setMeta('admin', { salt, hash: scryptSync(password, salt, 64).toString('hex') });
          } else {
            insist(saved, 'Créez d’abord le compte administrateur.');
            const hash = scryptSync(password, saved.salt, 64);
            if (!timingSafeEqual(hash, Buffer.from(saved.hash, 'hex'))) {
              this.failures++;
              if (this.failures >= 5) {
                this.lockedUntil = this.now().getTime() + 60000;
                this.failures = 0;
              }
              throw new Error('Mot de passe incorrect.');
            }
          }
          this.failures = 0;
          this.sessions.set(session, {
            until: this.now().getTime() + 10 * 60000,
            last: this.now().getTime(),
          });
          this.audit(session, method, {});
          return { ok: true };
        }
        case 'admin.touch':
          this.admin(session);
          return { ok: true };
        case 'admin.logout':
          this.sessions.delete(session);
          return { ok: true };
        case 'catalog.save': {
          this.admin(session);
          const p = productSchema.parse(input);
          insist(
            categories.some((c) => c.id === p.category && c.kind === p.kind),
            'Catégorie et type incompatibles.',
          );
          if (['taco', 'plate', 'signature'].includes(p.kind))
            insist(
              p.meatCount !== undefined &&
                (p.kind === 'plate' ? p.meatCount <= 3 : p.meatCount >= 1 && p.meatCount <= (p.kind === 'signature' ? 1 : 4)),
              'Nombre de viandes invalide.',
            );
          insist(
            new Set(p.variants.map((v) => v.id)).size === p.variants.length,
            'Variantes dupliquées.',
          );
          this.transaction(() => {
            this.db
              .prepare(
                'INSERT INTO products VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',
              )
              .run(p.id, JSON.stringify(p));
            this.audit(session, method, p);
          });
          return { ok: true };
        }
        case 'settings.save': {
          this.admin(session);
          const s = settingsSchema.parse(input);
          for (const values of [
            s.sauces,
            s.meats,
            s.supplements.map((x) => x.id),
            s.gratins.map((x) => x.id),
          ])
            insist(new Set(values).size === values.length, 'Des choix sont dupliqués.');
          this.transaction(() => {
            this.setMeta('settings', s);
            this.audit(session, method, s);
          });
          return { ok: true };
        }
        case 'orders.create': {
          const req = orderSchema.parse(input);
          const hash = createHash('sha256').update(JSON.stringify(req)).digest('hex');
          const old = this.db
            .prepare('SELECT data,request_hash FROM orders WHERE request_id=?')
            .get(req.requestId);
          if (old) {
            this.order(Number((JSON.parse(old.data as string) as Order).id), session);
            insist(
              old.request_hash === hash,
              'Cette opération a déjà été utilisée avec une autre commande.',
            );
            return JSON.parse(old.data as string);
          }
          insist(
            new Set(req.lines.map((l) => l.key)).size === req.lines.length,
            'Lignes de commande dupliquées.',
          );
          const settings = this.settings();
          const lines = req.lines.map((l) => priceLine(l, this.products(), settings));
          if (req.channel === 'livraison') {
            insist(
              settings.deliveryFee !== null,
              'Configurez le tarif de livraison avant de valider une livraison.',
            );
            insist(
              req.customer?.name && req.customer.phone && req.customer.address,
              'Nom, téléphone et adresse sont obligatoires.',
            );
          } else insist(!req.payLater, 'Le règlement est requis avant l’envoi en cuisine.');
          const fee = req.channel === 'livraison' ? settings.deliveryFee! : 0;
          const total = lines.reduce((s, l) => s + l.quantity * l.unitPrice, fee);
          insist(total > 0, 'Le total doit être supérieur à zéro.');
          insist(
            total === req.expectedTotal,
            'Le prix a changé. Revenez à la caisse et vérifiez le total avant de payer.',
          );
          if (!req.payLater) {
            if (req.method === 'card')
              insist(req.cardApproved, 'Confirmez l’accord du terminal bancaire.');
            else insist(req.tendered >= total, 'Le montant reçu est insuffisant.');
          }
          return this.transaction(() => {
            const createdAt = this.now().toISOString(),
              day = parisDay(this.now());
            const r = this.db
              .prepare('INSERT INTO orders(request_id,request_hash,day,data) VALUES(?,?,?,?)')
              .run(req.requestId, hash, day, '{}');
            const id = Number(r.lastInsertRowid);
            const o: Order = {
              id,
              requestId: req.requestId,
              number: String(id).padStart(4, '0'),
              createdAt,
              day,
              channel: req.channel,
              method: req.method,
              paymentStatus: req.payLater ? 'unpaid' : 'paid',
              customer: req.channel === 'livraison' ? req.customer : null,
              total,
              deliveryFee: fee,
              tendered: !req.payLater && req.method === 'cash' ? req.tendered : total,
              lines,
              refunded: 0,
              feeRefunded: false,
            };
            this.save(o);
            this.print(o, 'customer');
            this.print(o, 'kitchen');
            this.audit(session, method, { orderId: id, total });
            if (o.paymentStatus === 'paid' && o.method === 'cash')
              this.audit(session, 'drawer.simulated', { orderId: id });
            return o;
          });
        }
        case 'orders.importOnline': {
          const req = z
            .object({
              id: z.uuid(),
              orderNumber: z.number().int().positive(),
              status: z.literal('paid'),
              paymentStatus: z.literal('paid'),
              createdAt: z.iso.datetime(),
              customerName: z.string().trim().min(1).max(120),
              customerEmail: z.email().nullable(),
              customerPhone: z.string().trim().min(1).max(40),
              deliveryAddress: z.string().trim().min(1).max(500),
              comment: z.string().max(500),
              subtotalCents: z.number().int().positive(),
              deliveryFeeCents: z.number().int().min(0),
              totalCents: z.number().int().positive(),
              lines: z
                .array(
                  z.object({
                    id: z.uuid(),
                    productId: z.string().nullable(),
                    name: z.string().trim().min(1).max(120),
                    quantity: z.number().int().min(1).max(99),
                    unitPriceCents: z.number().int().positive(),
                    choices: z.record(z.string(), z.unknown()),
                    instructions: z.string().max(500),
                  }),
                )
                .min(1)
                .max(100),
            })
            .strict()
            .parse(input);
          const amount = req.lines.reduce((sum, item) => sum + item.quantity * item.unitPriceCents, 0);
          insist(amount === req.subtotalCents, 'Le sous-total de la commande web est invalide.');
          insist(amount + req.deliveryFeeCents === req.totalCents, 'Le total de la commande web est invalide.');
          const requestHash = createHash('sha256').update(JSON.stringify(req)).digest('hex');
          const old = this.db.prepare('SELECT data,request_hash FROM orders WHERE request_id=?').get(req.id);
          if (old) {
            const saved = JSON.parse(old.data as string) as Order;
            insist(old.request_hash === requestHash, 'Cette commande web a déjà été importée avec un autre contenu.');
            return saved;
          }
          const createdAt = new Date(req.createdAt);
          insist(Number.isFinite(createdAt.getTime()), 'Date de commande invalide.');
          return this.transaction(() => {
            const row = this.db
              .prepare('INSERT INTO orders(request_id,request_hash,day,data) VALUES(?,?,?,?)')
              .run(req.id, requestHash, parisDay(createdAt), '{}');
            const id = Number(row.lastInsertRowid);
            const products = new Map(this.products().map((p) => [p.id, p]));
            const lines = req.lines.map((item) => {
              const product = item.productId ? products.get(item.productId) : undefined;
              const defaults = product
                ? defaultChoices(product)
                : { meats: [], vegetables: [], sauceMode: 'none' as const, sauces: [], fries: false, cheeseSauce: false, supplements: {}, gratin: '', removed: [], variant: '' };
              const choices = { ...defaults, ...item.choices } as import('../src/shared/model.ts').Choices;
              const details = Object.entries(item.choices)
                .filter(([, value]) => value !== null && value !== '' && value !== false && (!Array.isArray(value) || value.length > 0))
                .map(([key, value]) => `${key} : ${Array.isArray(value) ? value.join(', ') : typeof value === 'object' ? JSON.stringify(value) : String(value)}`);
              return {
                key: item.id,
                productId: item.productId ?? item.id,
                quantity: item.quantity,
                choices,
                note: item.instructions,
                name: item.name,
                category: product?.category ?? 'online',
                unitPrice: item.unitPriceCents,
                details,
                refundedQuantity: 0,
              };
            });
            const order: Order = {
              id,
              requestId: req.id,
              number: String(id).padStart(4, '0'),
              createdAt: createdAt.toISOString(),
              day: parisDay(createdAt),
              channel: 'livraison',
              method: 'card',
              paymentStatus: 'paid',
              customer: { name: req.customerName, phone: req.customerPhone, address: req.deliveryAddress },
              total: req.totalCents,
              deliveryFee: req.deliveryFeeCents,
              comment: req.comment,
              tendered: req.totalCents,
              lines,
              refunded: 0,
              feeRefunded: false,
              source: 'online',
              onlineNumber: req.orderNumber,
            };
            this.save(order);
            this.print(order, 'customer');
            this.print(order, 'kitchen');
            this.audit(session, 'orders.importOnline', { onlineOrderNumber: req.orderNumber, orderId: id });
            return order;
          });
        }
        case 'orders.list':
          return this.allOrders().filter(
            (o) => this.isAdmin(session) || o.day >= shiftDay(parisDay(this.now()), -6),
          );
        case 'orders.refund': {
          const req = z
            .object({
              orderId: z.number().int(),
              requestId: z.uuid(),
              items: z
                .array(z.object({ key: z.string(), quantity: z.number().int().min(1).max(99) }))
                .max(100),
              includeFee: z.boolean(),
              reason: z.string().trim().min(3).max(500),
            })
            .parse(input);
          this.order(req.orderId, session);
          const requestHash = createHash('sha256').update(JSON.stringify(req)).digest('hex');
          const old = this.db
            .prepare('SELECT data FROM refunds WHERE request_id=?')
            .get(req.requestId);
          if (old) {
            const saved = JSON.parse(old.data as string);
            insist(
              saved.requestHash === requestHash,
              'Ce remboursement a déjà été utilisé avec une autre demande.',
            );
            return saved;
          }
          return this.transaction(() => {
            const o = this.order(req.orderId, session);
            insist(
              o.paymentStatus === 'paid',
              'Un paiement non encaissé ne peut pas être remboursé.',
            );
            insist(
              new Set(req.items.map((i) => i.key)).size === req.items.length,
              'Sélection dupliquée.',
            );
            let amount = 0;
            for (const item of req.items) {
              const line = o.lines.find((l) => l.key === item.key);
              insist(
                line && item.quantity <= line.quantity - line.refundedQuantity,
                'Quantité de remboursement invalide.',
              );
              amount += line.unitPrice * item.quantity;
              line.refundedQuantity += item.quantity;
            }
            if (req.includeFee) {
              insist(o.deliveryFee > 0 && !o.feeRefunded, 'Frais non remboursables.');
              amount += o.deliveryFee;
              o.feeRefunded = true;
            }
            insist(
              amount > 0 && amount <= o.total - o.refunded,
              'Montant de remboursement invalide.',
            );
            o.refunded += amount;
            this.save(o);
            const refund: Omit<Refund, 'id'> = {
              orderId: o.id,
              amount,
              day: parisDay(this.now()),
              createdAt: this.now().toISOString(),
              reason: req.reason,
            };
            const row = this.db
              .prepare('INSERT INTO refunds(order_id,request_id,day,data) VALUES(?,?,?,?)')
              .run(o.id, req.requestId, refund.day, JSON.stringify({ ...refund, requestHash }));
            this.print(
              o,
              'refund',
              false,
              `L’ANGLE 49\nREMBOURSEMENT — ${o.number}\n${(amount / 100).toFixed(2)} EUR\nMotif : ${req.reason}\nSIMULATION — NON FISCAL`,
            );
            this.audit(session, method, { ...req, amount });
            return { ...refund, id: Number(row.lastInsertRowid) };
          });
        }
        case 'tickets.list': {
          const { orderId } = z.object({ orderId: z.number().int() }).parse(input);
          this.order(orderId, session);
          return this.db
            .prepare('SELECT id,data FROM print_jobs WHERE order_id=? ORDER BY id')
            .all(orderId)
            .map((r) => ({ ...JSON.parse(r.data as string), id: Number(r.id) }));
        }
        case 'tickets.reprint': {
          const { orderId, type } = z
            .object({ orderId: z.number().int(), type: z.enum(['customer', 'kitchen']) })
            .parse(input);
          const o = this.order(orderId, session);
          this.transaction(() => {
            this.print(o, type, true);
            this.audit(session, method, { orderId, type });
          });
          return { ok: true };
        }
        case 'drawer.open':
          this.audit(session, 'drawer.manual.simulated', {});
          return { simulated: true };
        case 'reports.get':
          return this.getReport(input, session);
        case 'reports.pdf':
          return { base64: await reportPdf(this.getReport(input, session)) };
        default:
          throw new Error('Action non prise en charge.');
      }
    } catch (e) {
      if (e instanceof z.ZodError)
        throw new Error(`Données invalides : ${e.issues[0]?.path.join('.') || 'formulaire'}.`);
      throw e;
    }
  }
}
