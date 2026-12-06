import type { Order } from '../src/shared/model.ts';
import { channelLabel, money } from '../src/shared/model.ts';
export function receipt(order: Order, type: 'customer' | 'kitchen', duplicate = false): string {
  const kitchen = type === 'kitchen';
  const lines = [
    'L’ANGLE 49',
    kitchen ? 'BON CUISINE' : 'TICKET CLIENT',
    `Commande ${order.number}`,
    new Date(order.createdAt).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }),
    channelLabel[order.channel],
  ];
  if (order.source === 'online') lines.push(`COMMANDE WEB #${order.onlineNumber ?? order.number} · LIVRAISON`);
  if (duplicate) lines.push('*** DUPLICATA ***');
  if (order.comment?.trim()) lines.push(`INSTRUCTIONS : ${order.comment.trim()}`);
  lines.push('────────────────────────────');
  for (const item of order.lines) {
    lines.push(
      `${item.quantity} × ${item.name}${kitchen ? '' : `  ${money(item.unitPrice * item.quantity)}`}`,
    );
    lines.push(...item.details.map((d) => `  ${d}`));
    if (item.note) lines.push(`  INSTRUCTIONS : ${item.note}`);
    lines.push('');
  }
  if (!kitchen) {
    if (order.deliveryFee) lines.push(`Livraison : ${money(order.deliveryFee)}`);
    lines.push(
      `TOTAL : ${money(order.total)}`,
      order.paymentStatus === 'paid'
        ? `RÉGLÉ — ${order.method === 'cash' ? 'Espèces' : 'Carte bancaire'}`
        : 'À PAYER À LA LIVRAISON',
    );
    if (order.paymentStatus === 'paid' && order.method === 'cash')
      lines.push(
        `Reçu : ${money(order.tendered)}`,
        `Monnaie : ${money(order.tendered - order.total)}`,
      );
  }
  if (order.customer)
    lines.push(
      '────────────────────────────',
      order.customer.name,
      order.customer.phone,
      order.customer.address,
    );
  lines.push('────────────────────────────', 'SIMULATION — NON FISCAL');
  return lines.join('\n');
}
