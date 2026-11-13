import type { CartLine, Product, SavedLine, Settings } from '../src/shared/model.ts';
import { previewPrice, vegetables, plateVegetables } from '../src/shared/model.ts';
export function insist(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
export function priceLine(line: CartLine, products: Product[], settings: Settings): SavedLine {
  const p = products.find((p) => p.id === line.productId && !p.archived);
  insist(p, 'Cet article n’est plus disponible.');
  const c = line.choices;
  const expected = ['taco', 'plate', 'signature'].includes(p.kind) ? (p.meatCount ?? 1) : 0;
  insist(c.meats.length === expected, `Choisissez ${expected} portion(s) de viande.`);
  insist(
    c.meats.every((x) => settings.meats.includes(x)),
    'Une viande sélectionnée n’est plus disponible.',
  );
  const veg =
    p.kind === 'plate'
      ? plateVegetables
      : ['burger', 'sandwich'].includes(p.kind)
        ? vegetables
        : [];
  insist(
    new Set(c.vegetables).size === c.vegetables.length &&
      c.vegetables.every((v) => veg.includes(v)),
    'Sélection de crudités invalide.',
  );
  const sauceAllowed = ['taco', 'burger', 'sandwich'].includes(p.kind);
  insist(
    c.sauces.length <= 2 &&
      new Set(c.sauces).size === c.sauces.length &&
      c.sauces.every((s) => settings.sauces.includes(s)),
    'Choisissez au maximum deux sauces disponibles.',
  );
  insist(
    sauceAllowed || c.sauces.length === 0,
    'Ce produit ne propose pas de sauces supplémentaires.',
  );
  if (c.sauceMode === 'custom')
    insist(sauceAllowed && c.sauces.length > 0, 'Choisissez une sauce ou « Sans sauce ».');
  else insist(c.sauces.length === 0, 'Sélection de sauce incohérente.');
  if (c.sauceMode === 'default')
    insist(Boolean(p.defaultSauce), 'Ce produit ne contient pas de sauce par défaut.');
  insist(
    p.kind === 'taco' ||
      (!c.fries &&
        !c.cheeseSauce &&
        !c.gratin &&
        Object.values(c.supplements).every((n) => n === 0)),
    'Options de tacos non autorisées pour ce produit.',
  );
  insist(
    Object.entries(c.supplements).every(
      ([id, n]) => n === 0 || settings.supplements.some((s) => s.id === id),
    ),
    'Supplément indisponible.',
  );
  insist(!c.gratin || settings.gratins.some((g) => g.id === c.gratin), 'Gratiné indisponible.');
  insist(
    new Set(c.removed).size === c.removed.length &&
      (p.kind === 'crepe' ? c.removed.every((r) => p.recipe.includes(r)) : c.removed.length === 0),
    'Utilisez les instructions pour cette demande.',
  );
  insist(
    p.variants.length ? p.variants.some((v) => v.id === c.variant) : !c.variant,
    'Choisissez une variante valide.',
  );
  const details: string[] = [];
  if (c.variant) details.push(p.variants.find((v) => v.id === c.variant)!.name);
  if (c.meats.length) {
    const counts = new Map<string, number>();
    c.meats.forEach((m) => counts.set(m, (counts.get(m) ?? 0) + 1));
    details.push([...counts].map(([m, n]) => `${n} × ${m}`).join(', '));
  }
  if (veg.length) {
    const removed = veg.filter((v) => !c.vegetables.includes(v));
    details.push(
      removed.length ? `SANS ${removed.join(', ').toUpperCase()}` : 'Toutes les crudités',
    );
  }
  if (sauceAllowed) {
    if (c.sauceMode === 'none')
      details.push(p.kind === 'taco' ? 'Sans sauce au choix' : 'SANS SAUCE');
    else details.push([p.defaultSauce, ...c.sauces].filter(Boolean).join(' + '));
  }
  if (p.kind === 'taco') {
    details.push(
      c.fries ? 'Avec frites' : 'SANS FRITES',
      c.cheeseSauce ? 'Avec sauce fromagère' : 'SANS SAUCE FROMAGÈRE',
    );
    for (const e of settings.supplements)
      if (c.supplements[e.id]) details.push(`Supplément : ${c.supplements[e.id]} × ${e.name}`);
    if (c.gratin)
      details.push(`Gratiné : ${settings.gratins.find((g) => g.id === c.gratin)!.name}`);
  }
  if (p.kind === 'signature') details.unshift(`Base : ${p.recipe.join(', ')}`);
  if (p.kind === 'crepe')
    details.push(
      `Garnitures : ${p.recipe.filter((x) => !c.removed.includes(x)).join(', ') || 'aucune'}`,
    );
  if (p.kind === 'child') details.push('Frites + Capri-Sun');
  c.removed.forEach((r) => details.push(`SANS ${r.toUpperCase()}`));
  return {
    ...line,
    name: p.name,
    category: p.category,
    unitPrice: previewPrice(p, c, settings),
    details,
    refundedQuantity: 0,
  };
}
