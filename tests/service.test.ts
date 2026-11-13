import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Service } from '../server/service';
import { initialProducts, initialSettings } from '../src/shared/catalog';
import {
  defaultChoices,
  parisDay,
  previewPrice,
  type Order,
  type Report,
  type Bootstrap,
  type PrintJob,
} from '../src/shared/model';
import { priceLine } from '../server/domain';
import { receipt } from '../server/receipts';
const make = () => new Service(':memory:', () => new Date('2026-11-13T15:00:00Z'));
const line = (id = 'cheese') => {
  const p = initialProducts.find((p) => p.id === id)!;
  return { key: randomUUID(), productId: id, quantity: 1, choices: defaultChoices(p), note: '' };
};
const request = (lines = [line()]) => ({
  requestId: randomUUID(),
  expectedTotal: lines.reduce(
    (sum, l) =>
      sum +
      previewPrice(
        initialProducts.find((p) => p.id === l.productId)!,
        l.choices,
        initialSettings,
      ) *
        l.quantity,
    0,
  ),
  lines,
  channel: 'emporter',
  method: 'cash',
  payLater: false,
  cardApproved: false,
  tendered: 10000,
  customer: null,
});
const setup = (s: Service) => s.call('admin.setup', { password: 'restaurant-test-49' }, 'owner');
test('authoritative menu has correct taco pricing and no size variants', () => {
  const tacos = initialProducts.filter((p) => p.kind === 'taco');
  assert.deepEqual(
    tacos.map((p) => p.price),
    [750, 890, 1050, 1190],
  );
  assert.ok(tacos.every((p) => p.variants.length === 0));
  assert.equal(initialProducts.filter((p) => p.kind === 'pizza').length, 8);
});
test('repeated meats and repeated supplements are priced in cents', () => {
  const l = line('taco-2');
  l.choices.meats = ['Kebab', 'Kebab'];
  l.choices.supplements = { 'extra-0': 2, 'extra-8': 1 };
  l.choices.gratin = 'gratin-2';
  const saved = priceLine(l, initialProducts, initialSettings);
  assert.equal(saved.unitPrice, 1590);
  assert.ok(saved.details.includes('2 × Kebab'));
  assert.ok(saved.details.includes('SANS FRITES'));
  assert.ok(saved.details.includes('SANS SAUCE FROMAGÈRE'));
  l.choices.fries = true;
  l.choices.cheeseSauce = true;
  assert.equal(priceLine(l, initialProducts, initialSettings).unitPrice, 1590);
});
test('meat portions required and unknown modifiers rejected', () => {
  assert.throws(() => priceLine(line('taco-2'), initialProducts, initialSettings), /2 portion/);
  const l = line();
  l.choices.gratin = 'gratin-0';
  assert.throws(() => priceLine(l, initialProducts, initialSettings), /Options de tacos/);
});
test('no sauce removes the base; custom choices keep the base and max two extras', () => {
  const settings = { ...initialSettings, sauces: ['Algérienne', 'Blanche', 'Samouraï'] };
  const l = line();
  l.choices.sauceMode = 'none';
  let s = priceLine(l, initialProducts, settings);
  assert.ok(s.details.includes('SANS SAUCE'));
  assert.ok(!s.details.some((d) => d.includes('Sauce burger')));
  l.choices.sauceMode = 'custom';
  l.choices.sauces = ['Algérienne', 'Blanche'];
  s = priceLine(l, initialProducts, settings);
  assert.ok(s.details.includes('Sauce burger + Algérienne + Blanche'));
  l.choices.sauces.push('Samouraï');
  assert.throws(() => priceLine(l, initialProducts, settings), /maximum deux/);
});
test('crêpe removals do not change price; pizza removals require instructions', () => {
  const l = line('crepe-sucree');
  l.choices.removed = ['Miel', 'Caramel'];
  const s = priceLine(l, initialProducts, initialSettings);
  assert.equal(s.unitPrice, 350);
  assert.ok(s.details.includes('SANS MIEL'));
  const pizza = line('pizza-orientale');
  pizza.choices.removed = ['Oignons'];
  assert.throws(() => priceLine(pizza, initialProducts, initialSettings), /instructions/);
});
test('assiettes have all four crudités and no sauce choices', () => {
  const l = line('assiette-1');
  assert.equal(l.choices.vegetables.length, 4);
  l.choices.meats = ['Kebab'];
  l.choices.sauceMode = 'custom';
  l.choices.sauces = ['Blanche'];
  assert.throws(
    () => priceLine(l, initialProducts, { ...initialSettings, sauces: ['Blanche'] }),
    /pas de sauces/,
  );
});
test('orders and tickets persist; idempotent retries cannot create duplicate sales', async () => {
  const s = make();
  try {
    const req = request();
    const first = (await s.call('orders.create', req)) as Order;
    const second = (await s.call('orders.create', req)) as Order;
    assert.equal(first.id, second.id);
    assert.equal(((await s.call('orders.list', {})) as Order[]).length, 1);
    assert.equal(((await s.call('tickets.list', { orderId: first.id })) as PrintJob[]).length, 2);
    await assert.rejects(s.call('orders.create', { ...req, tendered: 20000 }), /autre commande/);
    const jobs = (await s.call('tickets.list', { orderId: first.id })) as PrintJob[];
    assert.ok(jobs.every((j) => j.status === 'simulated'));
  } finally {
    s.close();
  }
});
test('reject unpaid counter, declined card and insufficient cash with no partial writes', async () => {
  const s = make();
  try {
    await assert.rejects(s.call('orders.create', { ...request(), payLater: true }), /règlement/);
    await assert.rejects(s.call('orders.create', { ...request(), method: 'card' }), /terminal/);
    await assert.rejects(s.call('orders.create', { ...request(), tendered: 100 }), /insuffisant/);
    assert.equal(((await s.call('orders.list', {})) as Order[]).length, 0);
  } finally {
    s.close();
  }
});
test('delivery cannot silently use an unknown fee; paid and unpaid are distinct', async () => {
  const s = make();
  try {
    const req = {
      ...request(),
      channel: 'livraison',
      expectedTotal: 900,
      payLater: true,
      customer: { name: 'Client test', phone: '0600000000', address: 'Adresse de test, Angers' },
    };
    await assert.rejects(s.call('orders.create', req), /tarif/);
    await setup(s);
    await s.call('settings.save', { ...initialSettings, deliveryFee: 250 }, 'owner');
    const o = (await s.call('orders.create', req)) as Order;
    assert.equal(o.total, 900);
    assert.equal(o.paymentStatus, 'unpaid');
    const report = (await s.call('reports.get', {
      from: '2026-11-13',
      to: '2026-11-13',
      method: 'all',
      channel: 'all',
    })) as Report;
    assert.equal(report.sales, 900);
    assert.equal(report.collected, 0);
    assert.equal(report.unpaid, 900);
    assert.match(receipt(o, 'customer'), /À PAYER À LA LIVRAISON/);
  } finally {
    s.close();
  }
});
test('catalog writes require admin; cashier access is enforced beyond the UI', async () => {
  const s = make();
  try {
    await assert.rejects(s.call('catalog.save', initialProducts[0]), /administrateur/);
    await setup(s);
    await assert.rejects(
      s.call('reports.get', {
        from: '2026-11-06',
        to: '2026-11-13',
        method: 'all',
        channel: 'all',
      }),
      /sept/,
    );
    await s.call(
      'reports.get',
      { from: '2026-01-01', to: '2026-11-13', method: 'all', channel: 'all' },
      'owner',
    );
    await s.call('admin.logout', {}, 'owner');
    await assert.rejects(s.call('settings.save', initialSettings, 'owner'), /administrateur/);
  } finally {
    s.close();
  }
});
test('admin credentials persist and login throttles failed attempts', async () => {
  const s = make();
  try {
    await setup(s);
    await s.call('admin.logout', {}, 'owner');
    for (let i = 0; i < 5; i++)
      await assert.rejects(
        s.call('admin.login', { password: 'wrong-password-49' }, 'owner'),
        /incorrect/,
      );
    await assert.rejects(
      s.call('admin.login', { password: 'restaurant-test-49' }, 'owner'),
      /tentatives/,
    );
  } finally {
    s.close();
  }
});
test('partial refunds are bounded, idempotent and leave historical prices intact', async () => {
  const s = make();
  try {
    const l = line();
    l.quantity = 2;
    const o = (await s.call('orders.create', request([l]))) as Order;
    await setup(s);
    await s.call('catalog.save', { ...initialProducts[0], price: 999, archived: true }, 'owner');
    const r = {
      orderId: o.id,
      requestId: randomUUID(),
      items: [{ key: l.key, quantity: 1 }],
      includeFee: false,
      reason: 'Erreur de commande',
    };
    await s.call('orders.refund', r);
    await s.call('orders.refund', r);
    let report = (await s.call('reports.get', {
      from: '2026-11-13',
      to: '2026-11-13',
      method: 'all',
      channel: 'all',
    })) as Report;
    assert.equal(report.refunds, 650);
    assert.equal(report.orders[0].lines[0].unitPrice, 650);
    await assert.rejects(
      s.call('orders.refund', {
        ...r,
        requestId: randomUUID(),
        items: [{ key: l.key, quantity: 2 }],
      }),
      /Quantité/,
    );
    assert.equal(report.sales, 1300);
  } finally {
    s.close();
  }
});
test('SQLite survives reopening and reports export a real PDF', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'caisse-test-'));
  const path = join(dir, 'test.sqlite');
  let s = new Service(path);
  try {
    const o = (await s.call('orders.create', request())) as Order;
    s.close();
    s = new Service(path);
    assert.equal(((await s.call('orders.list', {})) as Order[])[0].id, o.id);
    const pdf = (await s.call('reports.pdf', {
      from: parisDay(),
      to: parisDay(),
      method: 'all',
      channel: 'all',
    })) as { base64: string };
    assert.equal(Buffer.from(pdf.base64, 'base64').subarray(0, 4).toString(), '%PDF');
  } finally {
    s.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
test('French business dates respect midnight and daylight saving', () => {
  assert.equal(parisDay(new Date('2026-11-12T23:30:00Z')), '2026-11-13');
  assert.equal(parisDay(new Date('2026-07-01T22:30:00Z')), '2026-07-02');
});
test('a changed checkout total is rejected before money or tickets are recorded', async () => {
  const s = make();
  try {
    await assert.rejects(
      s.call('orders.create', { ...request(), expectedTotal: 600 }),
      /prix a changé/,
    );
    assert.equal(((await s.call('orders.list', {})) as Order[]).length, 0);
  } finally {
    s.close();
  }
});
test('refund retry identifier cannot be reused for a different amount', async () => {
  const s = make();
  try {
    const l = line();
    l.quantity = 2;
    const o = (await s.call('orders.create', request([l]))) as Order;
    const req = {
      orderId: o.id,
      requestId: randomUUID(),
      items: [{ key: l.key, quantity: 1 }],
      includeFee: false,
      reason: 'Retour client',
    };
    await s.call('orders.refund', req);
    await assert.rejects(
      s.call('orders.refund', { ...req, items: [{ key: l.key, quantity: 2 }] }),
      /autre demande/,
    );
  } finally {
    s.close();
  }
});
test('admin session expires and read-only bootstrap does not keep it alive', async () => {
  let clock = new Date('2026-11-13T15:00:00Z');
  const s = new Service(':memory:', () => clock);
  try {
    await setup(s);
    clock = new Date('2026-11-13T15:09:00Z');
    assert.equal(((await s.call('bootstrap', {}, 'owner')) as Bootstrap).isAdmin, true);
    clock = new Date('2026-11-13T15:11:00Z');
    assert.equal(((await s.call('bootstrap', {}, 'owner')) as Bootstrap).isAdmin, false);
    await assert.rejects(s.call('admin.touch', {}, 'owner'), /administrateur/);
  } finally {
    s.close();
  }
});
