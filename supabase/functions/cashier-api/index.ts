import { authenticatedUser, corsHeaders, dbRequest, json } from '../_shared/http.ts';
import { receiptText, type ReceiptOrder } from '../_shared/receipt.ts';

type Product = {
  id: string; category: string; kind: string; name: string; price: number; recipe: string[];
  defaultSauce?: string; meatCount?: number; variants: { id: string; name: string; price: number }[]; archived: boolean;
};
type Settings = {
  sauces: string[]; meats: string[]; supplements: { id: string; name: string; price: number }[];
  gratins: { id: string; name: string; price: number }[]; deliveryFee: number | null;
};
type DbOrder = Record<string, unknown> & {
  id: string; order_number: number; created_at: string; source: 'counter' | 'online';
  channel: 'sur_place' | 'emporter' | 'livraison'; payment_method: 'cash' | 'card' | null;
  payment_status: string; customer_name: string; customer_phone: string | null; delivery_address: string | null;
  comment: string; subtotal_cents: number; delivery_fee_cents: number; total_cents: number;
  tendered_cents: number; refunded_cents: number; fee_refunded: boolean;
  order_items: Record<string, unknown>[];
};

function insist(ok: unknown, message: string): asserts ok { if (!ok) throw new Error(message); }
function isRecord(value: unknown): value is Record<string, unknown> { return !!value && typeof value === 'object' && !Array.isArray(value); }
function isUuid(value: unknown): value is string { return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
function dayParis(value: string | Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
}
function shiftDay(day: string, amount: number) { const date = new Date(`${day}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + amount); return date.toISOString().slice(0, 10); }
function fromMenuRow(row: Record<string, unknown>): Product {
  const options = isRecord(row.options) ? row.options : {};
  return {
    id: String(row.id), category: String(row.category), kind: String(row.kind), name: String(row.name_fr),
    price: Number(row.price_cents), recipe: Array.isArray(row.recipe) ? row.recipe.map(String) : [],
    variants: Array.isArray(options.variants) ? options.variants as Product['variants'] : [], archived: !row.is_available,
    ...(typeof options.defaultSauce === 'string' ? { defaultSauce: options.defaultSauce } : {}),
    ...(typeof options.meatCount === 'number' ? { meatCount: options.meatCount } : {}),
  };
}
async function loadCatalog() {
  const [rows, settingsRows] = await Promise.all([
    dbRequest('menu_items?select=*&order=sort_order.asc') as Promise<Record<string, unknown>[]>,
    dbRequest('restaurant_settings?select=data&id=eq.1&limit=1') as Promise<{ data: Settings }[]>,
  ]);
  insist(settingsRows[0]?.data, 'Les réglages du restaurant manquent dans Supabase.');
  return { products: rows.map(fromMenuRow), settings: settingsRows[0].data };
}
function recordChoices(value: unknown) { insist(isRecord(value), 'Options de commande invalides.'); return value; }
function priceLine(input: unknown, products: Product[], settings: Settings) {
  insist(isRecord(input), 'Ligne de commande invalide.');
  const line = input;
  insist(typeof line.key === 'string' && line.key.length > 0 && line.key.length <= 100, 'Identifiant de ligne invalide.');
  insist(typeof line.productId === 'string', 'Article invalide.');
  insist(Number.isInteger(line.quantity) && Number(line.quantity) >= 1 && Number(line.quantity) <= 99, 'Quantité invalide.');
  insist(typeof line.note === 'string' && line.note.length <= 500, 'Consigne invalide.');
  const product = products.find((p) => p.id === line.productId && !p.archived);
  insist(product, 'Cet article n’est plus disponible.');
  const c = recordChoices(line.choices);
  for (const key of ['meats','vegetables','sauces','removed']) insist(Array.isArray(c[key]) && c[key].every((x) => typeof x === 'string'), 'Options de commande invalides.');
  insist(isRecord(c.supplements), 'Suppléments invalides.');
  insist(['default','none','custom'].includes(String(c.sauceMode)), 'Choix de sauce invalide.');
  insist(typeof c.fries === 'boolean' && typeof c.cheeseSauce === 'boolean' && typeof c.gratin === 'string' && typeof c.variant === 'string', 'Options de commande invalides.');
  const meats = c.meats as string[], vegetables = c.vegetables as string[], sauces = c.sauces as string[];
  const supplements = c.supplements as Record<string, unknown>;
  const expectedMeats = ['taco','plate','signature'].includes(product.kind) ? (product.meatCount ?? 1) : 0;
  insist(meats.length === expectedMeats && meats.every((m) => settings.meats.includes(m)), `Choisissez ${expectedMeats} portion(s) de viande disponible(s).`);
  const allowedVegetables = product.kind === 'plate' ? ['Oignons','Tomates','Salade','Betterave'] : ['burger','sandwich'].includes(product.kind) ? ['Oignons','Tomates','Salade'] : [];
  insist(new Set(vegetables).size === vegetables.length && vegetables.every((v) => allowedVegetables.includes(v)), 'Sélection de crudités invalide.');
  const sauceAllowed = ['taco','burger','sandwich'].includes(product.kind);
  insist(sauces.length <= 2 && new Set(sauces).size === sauces.length && sauces.every((s) => settings.sauces.includes(s)), 'Choisissez au maximum deux sauces disponibles.');
  insist(sauceAllowed || sauces.length === 0, 'Ce produit ne propose pas de sauces supplémentaires.');
  if (c.sauceMode === 'custom') insist(sauceAllowed && sauces.length > 0, 'Choisissez une sauce ou « Sans sauce ».');
  else insist(sauces.length === 0, 'Sélection de sauce incohérente.');
  if (c.sauceMode === 'default') insist(!!product.defaultSauce, 'Ce produit ne contient pas de sauce par défaut.');
  insist(product.kind === 'taco' || (!c.fries && !c.cheeseSauce && !c.gratin && Object.values(supplements).every((n) => n === 0)), 'Options de tacos non autorisées pour ce produit.');
  insist(Object.entries(supplements).every(([id,n]) => Number.isInteger(n) && Number(n) >= 0 && Number(n) <= 20 && (Number(n) === 0 || settings.supplements.some((x) => x.id === id))), 'Supplément indisponible.');
  insist(!c.gratin || settings.gratins.some((g) => g.id === c.gratin), 'Gratiné indisponible.');
  const removed = c.removed as string[];
  insist(new Set(removed).size === removed.length && (product.kind === 'crepe' ? removed.every((r) => product.recipe.includes(r)) : removed.length === 0), 'Utilisez les instructions pour cette demande.');
  insist(product.variants.length ? product.variants.some((v) => v.id === c.variant) : !c.variant, 'Choisissez une variante valide.');
  const details: string[] = [];
  if (c.variant) details.push(product.variants.find((v) => v.id === c.variant)!.name);
  if (meats.length) { const counts = new Map<string, number>(); meats.forEach((m) => counts.set(m, (counts.get(m) ?? 0) + 1)); details.push([...counts].map(([m,n]) => `${n} × ${m}`).join(', ')); }
  if (allowedVegetables.length) { const excluded = allowedVegetables.filter((v) => !vegetables.includes(v)); details.push(excluded.length ? `SANS ${excluded.join(', ').toUpperCase()}` : 'Toutes les crudités'); }
  if (sauceAllowed) details.push(c.sauceMode === 'none' ? (product.kind === 'taco' ? 'Sans sauce au choix' : 'SANS SAUCE') : [product.defaultSauce,...sauces].filter(Boolean).join(' + '));
  if (product.kind === 'taco') {
    details.push(c.fries ? 'Avec frites' : 'SANS FRITES', c.cheeseSauce ? 'Avec sauce fromagère' : 'SANS SAUCE FROMAGÈRE');
    for (const extra of settings.supplements) if (Number(supplements[extra.id] ?? 0)) details.push(`Supplément : ${supplements[extra.id]} × ${extra.name}`);
    if (c.gratin) details.push(`Gratiné : ${settings.gratins.find((g) => g.id === c.gratin)!.name}`);
  }
  if (product.kind === 'signature') details.unshift(`Base : ${product.recipe.join(', ')}`);
  if (product.kind === 'crepe') details.push(`Garnitures : ${product.recipe.filter((x) => !removed.includes(x)).join(', ') || 'aucune'}`);
  if (product.kind === 'child') details.push('Frites + Capri-Sun');
  removed.forEach((r) => details.push(`SANS ${r.toUpperCase()}`));
  const price = product.variants.find((v) => v.id === c.variant)?.price ?? product.price;
  const extras = product.kind === 'taco' ? settings.supplements.reduce((sum,x) => sum + x.price * Number(supplements[x.id] ?? 0),0) + (settings.gratins.find((g) => g.id === c.gratin)?.price ?? 0) : 0;
  return { key: line.key, productId: product.id, quantity: Number(line.quantity), choices: c, note: line.note, name: product.name, category: product.category, unitPrice: price + extras, details, refundedQuantity: 0 };
}
function itemDetails(item: Record<string, unknown>) {
  if (Array.isArray(item.details) && item.details.length) return item.details.map(String);
  const c = isRecord(item.choices) ? item.choices : {};
  return Object.entries(c).filter(([,v]) => v !== null && v !== '' && v !== false && (!Array.isArray(v) || v.length)).map(([k,v]) => `${k} : ${Array.isArray(v) ? v.join(', ') : isRecord(v) ? JSON.stringify(v) : String(v)}`);
}
function mapOrder(row: DbOrder) {
  const paid = row.payment_status === 'paid' || row.payment_status === 'refunded';
  return {
    id: row.id, requestId: String(row.cashier_request_id ?? row.checkout_request_id ?? row.id), number: String(row.order_number).padStart(4,'0'),
    createdAt: row.created_at, day: dayParis(row.created_at), channel: row.channel, method: row.payment_method ?? 'card',
    paymentStatus: paid ? 'paid' : 'unpaid', customer: row.channel === 'livraison' ? { name: row.customer_name, phone: row.customer_phone ?? '', address: row.delivery_address ?? '' } : null,
    total: Number(row.total_cents), deliveryFee: Number(row.delivery_fee_cents), comment: row.comment ?? '', tendered: Number(row.tendered_cents ?? 0),
    refunded: Number(row.refunded_cents ?? 0), feeRefunded: Boolean(row.fee_refunded), source: row.source,
    onlineNumber: row.source === 'online' ? Number(row.order_number) : undefined,
    lines: (row.order_items ?? []).map((item) => ({ key:String(item.id), productId:String(item.menu_item_id ?? item.id), quantity:Number(item.quantity), choices:isRecord(item.choices) ? item.choices : {}, note:String(item.instructions ?? ''), name:String(item.name_snapshot), category:String(item.category_snapshot ?? 'online'), unitPrice:Number(item.unit_price_cents), details:itemDetails(item), refundedQuantity:Number(item.refunded_quantity ?? 0) })),
  };
}
function receiptOrder(order: ReturnType<typeof mapOrder>): ReceiptOrder {
  return { number:order.number, createdAt:order.createdAt, channel:order.channel, source:order.source, onlineNumber:order.onlineNumber, comment:order.comment,
    lines:order.lines.map((line) => ({ quantity:line.quantity, name:line.name, unitPrice:line.unitPrice, details:line.details, note:line.note })),
    deliveryFee:order.deliveryFee, total:order.total, paymentStatus:order.paymentStatus, method:order.method, tendered:order.tendered, customer:order.customer };
}
async function orderById(id: string) {
  const query = new URLSearchParams({ select:'*,order_items(*)', id:`eq.${id}`, limit:'1' });
  const rows = await dbRequest(`orders?${query}`) as DbOrder[];
  insist(rows[0], 'Commande introuvable.');
  return mapOrder(rows[0]);
}
async function fetchAllOrders(extra = '') {
  const result: DbOrder[] = [];
  for (let start = 0; ; start += 1000) {
    const response = await dbRequest(`orders?select=*,order_items(*)${extra}&order=created_at.desc`, { headers:{ Range:`${start}-${start+999}` } }) as DbOrder[];
    result.push(...response);
    if (response.length < 1000) return result;
  }
}
function validateReport(value: unknown) {
  insist(isRecord(value), 'Filtres de rapport invalides.');
  const { from,to,method,channel } = value;
  insist(typeof from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(from) && typeof to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(to) && from <= to && to <= dayParis(new Date()), 'Période de rapport invalide.');
  insist(['all','cash','card'].includes(String(method)) && ['all','sur_place','emporter','livraison'].includes(String(channel)), 'Filtres de rapport invalides.');
  return { from,to,method:method as 'all'|'cash'|'card',channel:channel as 'all'|'sur_place'|'emporter'|'livraison' };
}
async function report(input: unknown, isAdmin: boolean) {
  const filters = validateReport(input), today = dayParis(new Date());
  insist(isAdmin || filters.from >= shiftDay(today,-6), 'Accès limité aux sept derniers jours.');
  insist((new Date(`${filters.to}T12:00:00Z`).getTime()-new Date(`${filters.from}T12:00:00Z`).getTime())/86400000 <= 3660,'La période est trop longue.');
    const start = parisMidnight(filters.from), end = parisMidnight(shiftDay(filters.to,1));
  const range = `&created_at=gte.${encodeURIComponent(start)}&created_at=lt.${encodeURIComponent(end)}`;
  const [rows,refundRows] = await Promise.all([
    fetchAllOrders(range),
    dbRequest(`refunds?select=*&day=gte.${filters.from}&day=lte.${filters.to}&order=created_at.desc`) as Promise<Record<string,unknown>[]>,
  ]);
  const orders = rows.map(mapOrder).filter((o) => (filters.method==='all'||o.method===filters.method)&&(filters.channel==='all'||o.channel===filters.channel));
  const matching = new Map(orders.map((o) => [o.id,o]));
  const refunds = refundRows.filter((r) => matching.has(String(r.order_id))).map((r) => ({ orderId:String(r.order_id), amount:Number(r.amount_cents), day:String(r.day), createdAt:String(r.created_at), reason:String(r.reason), id:String(r.id) }));
  const sum = (list: typeof orders) => list.reduce((total,o)=>total+o.total,0);
  const paid = orders.filter((o)=>o.paymentStatus==='paid');
  const days=[] as {day:string;sales:number;collected:number;refunds:number}[];
  for(let day=filters.from;day<=filters.to;day=shiftDay(day,1)) days.push({day,sales:sum(orders.filter((o)=>o.day===day)),collected:sum(paid.filter((o)=>o.day===day)),refunds:refunds.filter((r)=>r.day===day).reduce((s,r)=>s+r.amount,0)});
  return { filters,sales:sum(orders),collected:sum(paid),refunds:refunds.reduce((s,r)=>s+r.amount,0),unpaid:sum(orders.filter((o)=>o.paymentStatus==='unpaid')),count:orders.length,average:orders.length?Math.round(sum(orders)/orders.length):0,cash:sum(paid.filter((o)=>o.method==='cash')),card:sum(paid.filter((o)=>o.method==='card')),days,orders };
}
function parisMidnight(day: string) {
  const utcGuess = new Date(`${day}T00:00:00Z`);
  const parts = new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(utcGuess);
  const get=(type:string)=>Number(parts.find((part)=>part.type===type)?.value);
  const localAsUtc=Date.UTC(get('year'),get('month')-1,get('day'),get('hour'));
  return new Date(utcGuess.getTime()-(localAsUtc-utcGuess.getTime())).toISOString();
}
async function sha256(value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const hash = await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(hash)].map((x)=>x.toString(16).padStart(2,'0')).join('');
}
async function handle(method: string, payload: unknown, user: { id: string; app_metadata?: { role?: string } }) {
  const role = user.app_metadata?.role ?? '', isAdmin = role === 'admin';
  insist(['admin','cashier'].includes(role), 'Rôle caisse ou administration requis.');
  if (method === 'admin.login') return {ok:true,role};
  if (method === 'admin.touch') { insist(isAdmin, 'Accès administrateur requis.'); return {ok:true}; }
  if (method === 'bootstrap') {
    const {products,settings}=await loadCatalog();
    const today=dayParis(new Date());
    return {products,settings,adminReady:true,isAdmin,today,cutoff:shiftDay(today,-6),hardware:'simulation',staffAuthorized:true};
  }
  if (method === 'settings.save') {
    insist(isAdmin, 'Réservé à l’administration.');
    insist(isRecord(payload) && Array.isArray(payload.sauces) && Array.isArray(payload.meats) && Array.isArray(payload.supplements) && Array.isArray(payload.gratins), 'Réglages invalides.');
    const data=payload as Settings;
    insist(data.meats.length>0 && data.sauces.every((x)=>typeof x==='string'&&x.length<=80) && data.meats.every((x)=>typeof x==='string'&&x.length<=80), 'Options invalides.');
    for (const list of [data.sauces,data.meats,data.supplements.map((x)=>x.id),data.gratins.map((x)=>x.id)]) insist(new Set(list).size===list.length,'Des choix sont dupliqués.');
    insist(data.deliveryFee===null || (Number.isInteger(data.deliveryFee)&&data.deliveryFee>=0&&data.deliveryFee<=10000),'Tarif de livraison invalide.');
    await dbRequest('restaurant_settings?id=eq.1',{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data,updated_at:new Date().toISOString()})});
    return {ok:true};
  }
  if (method === 'orders.create') {
    insist(isRecord(payload), 'Commande invalide.');
    const raw=payload;
    insist(isUuid(raw.requestId),'Identifiant de commande invalide.');
    insist(Array.isArray(raw.lines)&&raw.lines.length>=1&&raw.lines.length<=100,'Panier invalide.');
    insist(['sur_place','emporter','livraison'].includes(String(raw.channel))&&['cash','card'].includes(String(raw.method)),'Mode de commande invalide.');
    insist(typeof raw.payLater==='boolean'&&typeof raw.cardApproved==='boolean'&&Number.isInteger(raw.expectedTotal)&&Number.isInteger(raw.tendered),'Paiement invalide.');
    insist(new Set(raw.lines.map((x)=>isRecord(x)?x.key:null)).size===raw.lines.length,'Lignes de commande dupliquées.');
    const req=raw as {requestId:string;expectedTotal:number;lines:unknown[];channel:'sur_place'|'emporter'|'livraison';method:'cash'|'card';payLater:boolean;cardApproved:boolean;tendered:number;customer?:Record<string,unknown>|null};
    const customer=isRecord(req.customer)?req.customer:{};
    const {products,settings}=await loadCatalog();
    const lines=req.lines.map((line)=>priceLine(line,products,settings));
    if(req.channel==='livraison') { insist(settings.deliveryFee!==null,'Configurez le tarif de livraison avant de valider une livraison.'); insist(typeof customer.name==='string'&&customer.name.trim()&&typeof customer.phone==='string'&&customer.phone.trim()&&typeof customer.address==='string'&&customer.address.trim(),'Nom, téléphone et adresse sont obligatoires.'); }
    else insist(!req.payLater,'Le règlement est requis avant l’envoi en cuisine.');
    const deliveryFee=req.channel==='livraison'?settings.deliveryFee!:0, subtotal=lines.reduce((sum,line)=>sum+line.quantity*line.unitPrice,0), total=subtotal+deliveryFee;
    insist(total>0&&total===req.expectedTotal,'Le prix a changé. Vérifiez le total avant d’encaisser.');
    if(!req.payLater) { if(req.method==='card') insist(req.cardApproved,'Confirmez l’accord du terminal bancaire.'); else insist(req.tendered>=total,'Le montant reçu est insuffisant.'); }
    const inputHash=await sha256(req), now=new Date().toISOString();
    const orderPayload={cashier_request_id:req.requestId,cashier_request_hash:inputHash,created_by:user.id,status:'preparing',channel:req.channel,payment_method:req.method,payment_status:req.payLater?'pay_on_delivery':'paid',customer_name:typeof customer.name==='string'&&customer.name.trim()?customer.name.trim():'Client comptoir',customer_email:null,customer_phone:typeof customer.phone==='string'&&customer.phone.trim()?customer.phone.trim():null,delivery_address:typeof customer.address==='string'&&customer.address.trim()?customer.address.trim():null,comment:'',subtotal_cents:subtotal,delivery_fee_cents:deliveryFee,total_cents:total,tendered_cents:!req.payLater&&req.method==='cash'?req.tendered:0,locale:'fr'};
    const dbItems=lines.map((line)=>({menu_item_id:line.productId,name_snapshot:line.name,quantity:line.quantity,unit_price_cents:line.unitPrice,choices:line.choices,instructions:line.note,category_snapshot:line.category,details:line.details}));
    const temp:ReceiptOrder={number:'{{orderNumber}}',createdAt:now,channel:req.channel,source:'counter',comment:'',lines:lines.map((line)=>({quantity:line.quantity,name:line.name,unitPrice:line.unitPrice,details:line.details,note:line.note})),deliveryFee,total,paymentStatus:req.payLater?'unpaid':'paid',method:req.method,tendered:orderPayload.tendered_cents,customer:req.channel==='livraison'?{name:String(customer.name).trim(),phone:String(customer.phone).trim(),address:String(customer.address).trim()}:null};
    const receiptRows=[{type:'customer',receipt_text:receiptText(temp,'customer')},{type:'kitchen',receipt_text:receiptText(temp,'kitchen')}];
    await dbRequest('rpc/cashier_create_order',{method:'POST',body:JSON.stringify({p_order:orderPayload,p_items:dbItems,p_receipts:receiptRows})});
    return await orderById(await findOrderId(req.requestId));
  }
  if (method === 'orders.list') {
    const today=dayParis(new Date()), cutoff=shiftDay(today,-6);
    const range=isAdmin?'':`&created_at=gte.${encodeURIComponent(new Date(`${cutoff}T00:00:00+01:00`).toISOString())}`;
    return (await fetchAllOrders(range)).map(mapOrder);
  }
  if (method === 'tickets.list') {
    insist(isRecord(payload)&&isUuid(payload.orderId),'Identifiant de commande invalide.');
    await orderById(String(payload.orderId));
    const rows=await dbRequest(`receipt_jobs?select=*&order_id=eq.${payload.orderId}&order=created_at.asc`) as Record<string,unknown>[];
    return rows.map((row)=>({id:String(row.id),orderId:String(row.order_id),type:String(row.type),status:'simulated',createdAt:String(row.created_at),text:String(row.text),duplicate:!!row.duplicate}));
  }
  if (method === 'tickets.reprint') {
    insist(isRecord(payload)&&isUuid(payload.orderId)&&['customer','kitchen'].includes(String(payload.type)),'Duplicata invalide.');
    const order=await orderById(String(payload.orderId));
    const rOrder=receiptOrder(order);
    await dbRequest('receipt_jobs',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({order_id:order.id,type:payload.type,status:'simulated',text:receiptText(rOrder,payload.type as 'customer'|'kitchen',true),duplicate:true})});
    return {ok:true};
  }
  if (method === 'orders.refund') {
    insist(isRecord(payload)&&isUuid(payload.orderId)&&isUuid(payload.requestId),'Demande de remboursement invalide.');
    insist(Array.isArray(payload.items)&&payload.items.length<=100&&typeof payload.includeFee==='boolean'&&typeof payload.reason==='string'&&payload.reason.trim().length>=3&&payload.reason.length<=500,'Remboursement invalide.');
    insist(new Set(payload.items.map((x)=>isRecord(x)?x.key:null)).size===payload.items.length,'Sélection dupliquée.');
    const order=await orderById(String(payload.orderId));
    for(const item of payload.items) insist(isRecord(item)&&isUuid(item.key)&&Number.isInteger(item.quantity)&&item.quantity>=1&&item.quantity<=99,'Quantité de remboursement invalide.');
    const normalized={orderId:payload.orderId,items:payload.items.map((x)=>({key:String((x as Record<string,unknown>).key),quantity:Number((x as Record<string,unknown>).quantity)})),includeFee:payload.includeFee,reason:payload.reason.trim()};
    const requestHash=await sha256(normalized);
    const refundText=`L’ANGLE 49\nREMBOURSEMENT — {{orderNumber}}\n{{refundAmount}} EUR\nMotif : ${normalized.reason}\nSIMULATION — NON FISCAL`;
    const result=await dbRequest('rpc/cashier_refund_order',{method:'POST',body:JSON.stringify({p_order_id:payload.orderId,p_request_id:payload.requestId,p_request_hash:requestHash,p_items:payload.items.map((x)=>({id:x.key,quantity:x.quantity})),p_include_fee:payload.includeFee,p_reason:payload.reason.trim(),p_staff_id:user.id,p_receipt_text:refundText})});
    return result;
  }
  if (method === 'reports.get') return report(payload,isAdmin);
  if (method === 'drawer.open') return {simulated:true};
  throw new Error('Action non prise en charge.');
}
async function findOrderId(requestId: string) {
  const rows=await dbRequest(`orders?select=id&cashier_request_id=eq.${requestId}&limit=1`) as {id:string}[];
  insist(rows[0]?.id,'La commande a été enregistrée mais reste introuvable.');
  return rows[0].id;
}

Deno.serve(async (request: Request) => {
  if(request.method==='OPTIONS') return new Response('ok',{headers:corsHeaders()});
  if(request.method!=='POST') return json({message:'Méthode non autorisée.'},405);
  try {
    const user=await authenticatedUser(request);
    if(!user?.id) return json({message:'Connexion Supabase requise.'},401);
    const body=await request.json() as {method?:string;payload?:unknown};
    if(typeof body.method!=='string') return json({message:'Action invalide.'},400);
    const data=await handle(body.method,body.payload??{},user);
    return json({data});
  } catch(cause) { return json({message:(cause as Error).message||'Erreur Supabase.'},500); }
});
