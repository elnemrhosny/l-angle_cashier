export type Kind =
  | 'burger'
  | 'sandwich'
  | 'taco'
  | 'plate'
  | 'pizza'
  | 'family'
  | 'signature'
  | 'crepe'
  | 'panini'
  | 'sharing'
  | 'child'
  | 'salad'
  | 'pastry'
  | 'couscous'
  | 'fries';
export interface Variant {
  id: string;
  name: string;
  price: number;
}
export interface Product {
  id: string;
  category: string;
  kind: Kind;
  name: string;
  price: number;
  recipe: string[];
  defaultSauce?: string;
  meatCount?: number;
  variants: Variant[];
  archived: boolean;
}
export interface Extra {
  id: string;
  name: string;
  price: number;
}
export interface Settings {
  sauces: string[];
  meats: string[];
  supplements: Extra[];
  gratins: Extra[];
  deliveryFee: number | null;
}
export interface Choices {
  meats: string[];
  vegetables: string[];
  sauceMode: 'default' | 'none' | 'custom';
  sauces: string[];
  fries: boolean;
  cheeseSauce: boolean;
  supplements: Record<string, number>;
  gratin: string;
  removed: string[];
  variant: string;
}
export interface CartLine {
  key: string;
  productId: string;
  quantity: number;
  choices: Choices;
  note: string;
}
export interface SavedLine extends CartLine {
  name: string;
  category: string;
  unitPrice: number;
  details: string[];
  refundedQuantity: number;
}
export type Channel = 'sur_place' | 'emporter' | 'livraison';
export type Method = 'cash' | 'card';
export interface Order {
  id: number | string;
  requestId: string;
  number: string;
  createdAt: string;
  day: string;
  channel: Channel;
  method: Method;
  paymentStatus: 'paid' | 'unpaid';
  customer: { name: string; phone: string; address: string } | null;
  total: number;
  deliveryFee: number;
  comment?: string;
  tendered: number;
  lines: SavedLine[];
  refunded: number;
  feeRefunded: boolean;
  source?: 'counter' | 'online';
  onlineNumber?: number;
}
export interface PrintJob {
  id: number | string;
  orderId: number | string;
  type: 'customer' | 'kitchen' | 'refund';
  status: 'simulated';
  createdAt: string;
  text: string;
  duplicate: boolean;
}
export interface Refund {
  id: number | string;
  orderId: number | string;
  amount: number;
  day: string;
  createdAt: string;
  reason: string;
}
export interface Bootstrap {
  products: Product[];
  settings: Settings;
  adminReady: boolean;
  isAdmin: boolean;
  today: string;
  cutoff: string;
  hardware: 'simulation';
  staffAuthorized?: boolean;
}
export interface ReportFilters {
  from: string;
  to: string;
  method: 'all' | Method;
  channel: 'all' | Channel;
}
export interface Report {
  filters: ReportFilters;
  sales: number;
  collected: number;
  refunds: number;
  unpaid: number;
  count: number;
  average: number;
  cash: number;
  card: number;
  days: { day: string; sales: number; collected: number; refunds: number }[];
  orders: Order[];
}
export const categories = [
  { id: 'burgers', name: 'Burgers', kind: 'burger' },
  { id: 'tacos', name: 'Tacos', kind: 'taco' },
  { id: 'signature', name: 'Signature', kind: 'signature' },
  { id: 'sandwichs', name: 'Sandwichs', kind: 'sandwich' },
  { id: 'pizzas', name: 'Pizzas', kind: 'pizza' },
  { id: 'famille', name: 'Nos spécialités', kind: 'family' },
  { id: 'assiettes', name: 'Assiettes', kind: 'plate' },
  { id: 'paninis', name: 'Paninis', kind: 'panini' },
  { id: 'crepes', name: 'Crêpes', kind: 'crepe' },
  { id: 'enfant', name: 'Menu enfant', kind: 'child' },
  { id: 'salades', name: 'Salades', kind: 'salad' },
  { id: 'patisseries', name: 'Pâtisseries', kind: 'pastry' },
  { id: 'partager', name: 'À partager', kind: 'sharing' },
  { id: 'couscous', name: 'Couscous', kind: 'couscous' },
  { id: 'frites', name: 'Frites & extras', kind: 'fries' },
] as const;
export const vegetables = ['Oignons', 'Tomates', 'Salade'];
export const plateVegetables = [...vegetables, 'Betterave'];
export const channelLabel: Record<Channel, string> = {
  sur_place: 'Sur place',
  emporter: 'À emporter',
  livraison: 'Livraison',
};
export const money = (cents: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(cents / 100);
export const parisDay = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
export function shiftDay(day: string, amount: number) {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + amount);
  return d.toISOString().slice(0, 10);
}
export function defaultChoices(p: Product): Choices {
  return {
    meats: [],
    vegetables:
      p.kind === 'plate'
        ? [...plateVegetables]
        : ['burger', 'sandwich'].includes(p.kind)
          ? [...vegetables]
          : [],
    sauceMode: p.defaultSauce ? 'default' : 'none',
    sauces: [],
    fries: false,
    cheeseSauce: false,
    supplements: {},
    gratin: '',
    removed: [],
    variant: p.variants[0]?.id ?? '',
  };
}
export function previewPrice(product: Product, choices: Choices, settings: Settings) {
  let price = product.variants.find((v) => v.id === choices.variant)?.price ?? product.price;
  if (product.kind === 'taco') {
    for (const e of settings.supplements) price += e.price * (choices.supplements[e.id] ?? 0);
    price += settings.gratins.find((g) => g.id === choices.gratin)?.price ?? 0;
  }
  return price;
}
