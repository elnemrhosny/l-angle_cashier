import type { Product, Settings, Kind } from './model.ts';

const products: Product[] = [];
const add = (
  id: string,
  category: string,
  kind: Kind,
  name: string,
  price: number,
  recipe: string[],
  extra: Partial<Product> = {},
) => products.push({ id, category, kind, name, price, recipe, variants: [], archived: false, ...extra });

const pizzaSizes = (small: number, large: number) => [
  { id: 'petit', name: 'Petite', price: small },
  { id: 'grand', name: 'Grande', price: large },
];

// Prices and products below follow the latest QR menu supplied for L’Angle 49.
const pizzas: [string, string, number, number, string[]][] = [
  ['margherita', 'Margherita', 1000, 1200, ['Base sauce tomate', 'Mozzarella', 'Olives']],
  ['campione', 'Campione', 1300, 1600, ['Base sauce tomate', 'Viande hachée', 'Champignons']],
  ['regina', 'Régina', 1300, 1600, ['Base sauce tomate', 'Jambon', 'Champignons']],
  ['kebab', 'Kebab', 1300, 1600, ['Base sauce tomate', 'Viande kebab', 'Oignons']],
  ['neptune', 'Neptune', 1300, 1600, ['Base sauce tomate', 'Thon', 'Œuf', 'Olives']],
  ['bolognaise', 'Bolognaise', 1300, 1600, ['Base sauce tomate', 'Viande hachée', 'Pommes de terre']],
  ['vegetarienne', 'Végétarienne', 1300, 1600, ['Base sauce tomate', 'Poivrons', 'Tomates fraîches', 'Champignons']],
  ['4fromages', '4 Fromages', 1300, 1600, ['Base sauce tomate', 'Brie', 'Gorgonzola', 'Chèvre', 'Parmesan']],
  ['paysanne', 'Paysanne', 1300, 1600, ['Base sauce tomate', 'Viande hachée', 'Lardons', 'Raclette']],
  ['raclette', 'Raclette', 1300, 1600, ['Base crème fraîche', 'Jambon', 'Pommes de terre', 'Raclette']],
  ['romande', 'Romande', 1300, 1600, ['Base crème fraîche', 'Saumon', 'Citron']],
  ['savoyarde', 'Savoyarde', 1300, 1600, ['Base crème fraîche', 'Lardons', 'Pommes de terre']],
  ['chevre-miel', 'Chèvre Miel', 1300, 1600, ['Base crème fraîche', 'Chèvre', 'Miel']],
  ['campagnarde', 'Campagnarde', 1300, 1600, ['Base crème fraîche', 'Poulet', 'Champignons']],
  ['tartiflette', 'Tartiflette', 1300, 1600, ['Base crème fraîche', 'Lardons', 'Pommes de terre', 'Fromage à raclette']],
];
for (const [id, name, small, large, recipe] of pizzas)
  add(`pizza-${id}`, 'pizzas', 'pizza', name, small, recipe, { variants: pizzaSizes(small, large) });

add('cheese', 'burgers', 'burger', 'Cheese Burger', 700, ['Steak', 'Cheddar', 'Sauce burger'], { defaultSauce: 'Sauce burger' });
add('double', 'burgers', 'burger', 'Double Burger', 850, ['2 steaks', 'Cheddar', 'Sauce burger'], { defaultSauce: 'Sauce burger' });
add('crousty', 'burgers', 'burger', 'Crousty Burger', 750, ['Poulet croustillant', 'Galette de pommes de terre', 'Cheddar', 'Sauce burger'], { defaultSauce: 'Sauce burger' });
add('chicken', 'burgers', 'burger', 'Chicken Burger', 700, ['Poulet mariné', 'Cheddar', 'Sauce maison'], { defaultSauce: 'Sauce maison' });
add('vege', 'burgers', 'burger', 'Végé Burger', 800, ['Galette végétarienne', 'Cheddar', 'Sauce maison'], { defaultSauce: 'Sauce maison' });
add('royal', 'burgers', 'burger', 'Royal Burger', 1100, ['Steak', 'Œuf', 'Cheddar', 'Galette de pommes de terre']);

const meats = ['Kebab', 'Viande hachée', 'Cordon bleu', 'Nuggets', 'Tenders', 'Curry', 'Escalope', 'Merguez'];
for (const [count, price] of [[1, 900], [2, 1100], [3, 1300], [4, 1500]] as const)
  add(`taco-${count}`, 'tacos', 'taco', count === 4 ? 'Tacos Spécial · 4 viandes' : `Tacos ${count} viande${count > 1 ? 's' : ''}`, price, count === 4 ? ['Œuf', 'Gratiné au choix'] : [], { meatCount: count });

const sandwiches: [string, string, number, string[], string?][] = [
  ['s-chevre', 'Chèvre Miel', 790, ['Poulet', 'Fromage de chèvre', 'Miel']],
  ['s-kebab', 'Kebab', 650, ['Viande kebab'], 'Sauce maison'],
  ['s-chicken-raclette', 'Chicken Raclette', 850, ['Poulet', 'Raclette']],
  ['s-big-raclette', 'Big Raclette', 900, ['Raclette', 'Tenders', 'Cheddar', 'Oignons caramélisés']],
  ['s-maxi', 'Maxi Kebab', 790, ['Double viande kebab'], 'Sauce maison'],
  ['s-feta', 'Feta', 750, ['Poulet', 'Feta', 'Grenade']],
  ['s-falafel', 'Falafel', 690, ['Falafel', 'Crudités'], 'Sauce maison'],
  ['s-merguez', 'Merguez', 750, ['Merguez'], 'Sauce maison'],
  ['s-radical', 'Radical', 790, ['Poulet', 'Chorizo', 'Sauce fromagère'], 'Sauce fromagère'],
];
for (const [id, name, price, recipe, defaultSauce] of sandwiches)
  add(id, 'sandwichs', 'sandwich', name, price, recipe, defaultSauce ? { defaultSauce } : {});
add('signature-sandwich', 'signature', 'signature', 'Sandwich Spécial', 950, ['Escalope', 'Boursin', 'Œuf', 'Galette de pommes de terre', 'Cheddar'], { meatCount: 1 });
add('signature-assiette', 'signature', 'plate', 'Assiette Spéciale', 1700, ['Kebab', 'Brochette de poulet', 'Citron', 'Merguez'], { meatCount: 3, variants: [{ id: 'riz', name: 'Avec riz', price: 1700 }, { id: 'frites', name: 'Avec frites', price: 1700 }] });

const family: [string, string, number, string[]][] = [
  ['libanais', 'Le Libanais', 1390, ['Viande kebab', 'Oignons', 'Poivrons', 'Mozzarella']],
  ['makloub', 'Le Makloub', 1490, ['Poulet mariné', 'Œuf', 'Mozzarella', 'Sauce', 'Crudités']],
  ['baguette', 'Baguette Farcie', 1590, ['Viande au choix', 'Mozzarella']],
  ['chapati', 'Chapati', 1590, ['Viande au choix']],
];
for (const [id, name, price, recipe] of family) add(id, 'famille', 'family', name, price, recipe);

const paninis: [string, string, string][] = [
  ['panini-jambon', 'Panini Jambon', 'Jambon'],
  ['panini-chorizo', 'Panini Chorizo', 'Chorizo'],
  ['panini-hachee', 'Panini Viande hachée', 'Viande hachée'],
  ['panini-fromages', 'Panini 3 fromages', '3 fromages'],
  ['panini-curry', 'Panini Poulet curry', 'Poulet curry'],
];
for (const [id, name, meat] of paninis)
  add(id, 'paninis', 'panini', name, 550, [meat], { variants: [{ id: 'seul', name: 'Seul', price: 550 }, { id: 'frites', name: 'Avec frites', price: 700 }] });
add('panini-nutella', 'paninis', 'panini', 'Panini Nutella', 400, ['Nutella']);

for (const [count, price, id] of [[1, 1190, 'assiette-1'], [2, 1390, 'assiette-2'], [3, 1590, 'assiette-3']] as const)
  add(id, 'assiettes', 'plate', `Assiette ${count} viande${count > 1 ? 's' : ''}`, price, ['Riz ou frites', 'Crudités', 'Betterave'], { meatCount: count, variants: [{ id: 'riz', name: 'Avec riz', price }, { id: 'frites', name: 'Avec frites', price }] });
add('assiette-vegetarienne', 'assiettes', 'plate', 'Assiette Végétarienne', 1190, ['Riz ou frites', 'Crudités', 'Betterave'], { meatCount: 0, variants: [{ id: 'riz', name: 'Avec riz', price: 1190 }, { id: 'frites', name: 'Avec frites', price: 1190 }] });

add('crepe-normale', 'crepes', 'crepe', 'Crêpe Normale', 550, ['Nutella', 'Chocolat noir', 'Chocolat blanc', 'Sucre']);
add('crepe-speciale', 'crepes', 'crepe', 'Crêpe Spéciale', 750, ['Nutella ou chocolat', 'Fruit au choix : banane, fraise, kiwi, pistache ou amande']);
add('enfant', 'enfant', 'child', 'Menu Enfant', 700, ['Frites', 'Capri-Sun'], { variants: [{ id: 'cheese', name: 'Cheese burger', price: 700 }, { id: 'nuggets', name: '6 nuggets', price: 700 }] });

for (const [id, name, recipe] of [
  ['salade-chevre', 'Chèvre Chaud', ['Fromage de chèvre']],
  ['salade-pecheur', 'Pêcheur', ['Thon']],
  ['salade-cesar', 'César', ['Poulet']],
] as [string, string, string[]][]) add(id, 'salades', 'salad', name, 850, recipe);
for (const [id, name, price] of [
  ['cookie', 'Cookies', 550], ['tiramisu', 'Tiramisu', 650], ['muffin', 'Muffins', 550], ['tarte-daim', 'Tarte Daim', 650],
] as [string, string, number][]) add(id, 'patisseries', 'pastry', name, price, []);

const sharing: [string, string, number[]][] = [
  ['wings', 'Wings', [700, 1000, 1600]], ['nuggets', 'Nuggets', [500, 900, 1300]],
  ['camembert', 'Camembert', [600, 900, 1400]], ['mozza', 'Mozza-sticks', [600, 900, 1400]],
];
for (const [id, name, prices] of sharing)
  add(id, 'partager', 'sharing', name, prices[0], [], { variants: [6, 12, 24].map((q, i) => ({ id: String(q), name: `${q} pièces`, price: prices[i] })) });

for (const [id, name, price] of [
  ['couscous-vegetarien', 'Couscous Végétarien', 1000], ['couscous-agneau', 'Couscous Agneau', 1300],
  ['couscous-poulet', 'Couscous Poulet', 1600], ['couscous-merguez', 'Couscous Merguez', 1400],
] as [string, string, number][]) add(id, 'couscous', 'couscous', name, price, []);
for (const [id, name, price] of [
  ['frites-petite', 'Petite Frite', 300], ['frites-grande', 'Grande Frite', 450],
  ['viande-petite', 'Petite Viande', 600], ['viande-grande', 'Grande Viande', 1200],
] as [string, string, number][]) add(id, 'frites', 'fries', name, price, []);

export const initialProducts = products;
export const initialSettings: Settings = {
  sauces: [],
  meats,
  supplements: ['Cheddar', 'Kiri', 'Boursin', 'Raclette', 'Chèvre', 'Œuf', 'Galette de pommes de terre', 'Lardons', 'Bacon', 'Mozzarella'].map((name, i) => ({ id: `extra-${i}`, name, price: 150 })),
  gratins: ['Chèvre', 'Mozzarella', 'Raclette', 'Cheddar'].map((name, i) => ({ id: `gratin-${i}`, name, price: 250 })),
  deliveryFee: null,
};
