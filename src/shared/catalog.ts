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
) =>
  products.push({
    id,
    category,
    kind,
    name,
    price,
    recipe,
    variants: [],
    archived: false,
    ...extra,
  });
add('cheese', 'burgers', 'burger', 'Cheese Burger', 650, ['Steak', 'Cheddar'], {
  defaultSauce: 'Sauce burger',
});
add('double', 'burgers', 'burger', 'Double Burger', 850, ['2 steaks', 'Cheddar'], {
  defaultSauce: 'Sauce burger',
});
add('crousty', 'burgers', 'burger', 'Crousty Burger', 750, ['Poulet croustillant', 'Cheddar'], {
  defaultSauce: 'Sauce burger',
});
add('chicken', 'burgers', 'burger', 'Chicken Burger', 750, ['Poulet mariné', 'Cheddar'], {
  defaultSauce: 'Sauce maison',
});
add('royal', 'burgers', 'burger', 'Royal Burger', 890, ['Steak', 'Œuf', 'Cheddar'], {
  defaultSauce: 'Sauce burger',
});
add('vege', 'burgers', 'burger', 'Végé Burger', 690, ['Galette végétarienne', 'Cheddar'], {
  defaultSauce: 'Sauce maison',
});
[750, 890, 1050, 1190].forEach((price, i) =>
  add(`taco-${i + 1}`, 'tacos', 'taco', `Tacos ${i + 1} viande${i ? 's' : ''}`, price, [], {
    meatCount: i + 1,
  }),
);
add('s-chevre', 'sandwichs', 'sandwich', 'Chèvre Miel', 790, ['Poulet', 'Chèvre', 'Miel']);
add('s-kebab', 'sandwichs', 'sandwich', 'Kebab', 650, ['Viande kebab'], {
  defaultSauce: 'Sauce maison',
});
add('s-raclette', 'sandwichs', 'sandwich', 'Raclette', 790, ['Poulet', 'Raclette']);
add('s-maxi', 'sandwichs', 'sandwich', 'Maxi Kebab', 790, ['Double viande kebab'], {
  defaultSauce: 'Sauce maison',
});
add('s-feta', 'sandwichs', 'sandwich', 'Feta', 750, ['Poulet', 'Feta', 'Grenade']);
add('s-falafel', 'sandwichs', 'sandwich', 'Falafel', 690, ['Falafel', 'Crudités'], {
  defaultSauce: 'Sauce maison',
});
add('s-merguez', 'sandwichs', 'sandwich', 'Merguez', 750, ['Merguez'], {
  defaultSauce: 'Sauce maison',
});
add('s-radical', 'sandwichs', 'sandwich', 'Radical', 790, ['Poulet', 'Chorizo'], {
  defaultSauce: 'Sauce fromagère',
});
add(
  'signature',
  'signature',
  'signature',
  'Spéciale',
  950,
  ['Escalope', 'Boursin', 'Œuf', 'Galette de pommes de terre', 'Cheddar'],
  { meatCount: 1 },
);
const pizzas: [string, string, number, string[]][] = [
  ['margherita', 'Margherita', 790, ['Sauce tomate', 'Mozzarella', 'Origan']],
  [
    'orientale',
    'Orientale',
    890,
    ['Sauce tomate', 'Viande hachée', 'Poivrons', 'Oignons', 'Olives', 'Mozzarella'],
  ],
  ['campione', 'Campione', 950, ['Sauce tomate', 'Jambon', 'Champignons', 'Olives', 'Mozzarella']],
  [
    'vegetarienne',
    'Végétarienne',
    890,
    ['Sauce tomate', 'Poivrons', 'Oignons', 'Champignons', 'Olives', 'Maïs', 'Mozzarella'],
  ],
  ['chevre', 'Chèvre Miel', 1050, ['Crème fraîche', 'Chèvre', 'Miel', 'Mozzarella', 'Noix']],
  ['4fromages', '4 Fromages', 1150, ['Crème fraîche', 'Mozzarella', 'Chèvre', 'Bleu', 'Emmental']],
  [
    '6fromages',
    '6 Fromages',
    1290,
    ['Crème fraîche', 'Mozzarella', 'Chèvre', 'Bleu', 'Emmental', 'Reblochon', 'Parmesan'],
  ],
  ['reine', 'La Reine', 1050, ['Crème fraîche', 'Jambon', 'Champignons', 'Mozzarella']],
];
for (const [id, n, price, r] of pizzas) add(`pizza-${id}`, 'pizzas', 'pizza', n, price, r);
add('libanais', 'famille', 'family', 'Le Libanais', 1390, [
  'Viande kebab',
  'Oignons',
  'Poivrons',
  'Mozzarella',
]);
add('makloub', 'famille', 'family', 'Le Makloub', 1490, [
  'Poulet mariné',
  'Champignons',
  'Crème',
  'Mozzarella',
]);
add('baguette', 'famille', 'family', 'Baguette Farcie', 1590, [
  'Viande hachée',
  'Poivrons',
  'Oignons',
  'Mozzarella',
]);
add('panozzo', 'famille', 'family', 'Panozzo', 1590, [
  'Poulet',
  'Viande hachée',
  'Chorizo',
  'Sauce fromagère',
  'Mozzarella',
]);
[1190, 1390, 1590].forEach((price, i) =>
  add(
    `assiette-${i + 1}`,
    'assiettes',
    'plate',
    `Assiette ${i + 1} viande${i ? 's' : ''}`,
    price,
    [],
    { meatCount: i + 1 },
  ),
);
add('crepe-sucree', 'crepes', 'crepe', 'Crêpe Sucrée', 350, [
  'Nutella',
  'Banane',
  'Miel',
  'Caramel',
]);
add('crepe-speciale', 'crepes', 'crepe', 'Crêpe Spéciale', 490, [
  'Nutella',
  'Banane',
  'Biscuit',
  'Chantilly',
]);
['Jambon', 'Thon', 'Chorizo', 'Viande hachée', '3 fromages', 'Poulet curry'].forEach((n, i) =>
  add(`panini-${i}`, 'paninis', 'panini', `Panini ${n}`, 550, [n], {
    variants: [
      { id: 'seul', name: 'Seul', price: 550 },
      { id: 'frites', name: 'Avec frites', price: 700 },
    ],
  }),
);
add('panini-nutella', 'paninis', 'panini', 'Panini Nutella', 400, ['Nutella']);
const sharing: [string, string, number[]][] = [
  ['wings', 'Wings', [700, 1000, 1600]],
  ['nuggets', 'Nuggets', [500, 900, 1300]],
  ['camembert', 'Camembert', [600, 900, 1400]],
  ['mozza', 'Mozza-sticks', [600, 900, 1400]],
];
for (const [id, n, prices] of sharing)
  add(id, 'partager', 'sharing', n, prices[0], [], {
    variants: [6, 12, 24].map((q, i) => ({ id: String(q), name: `${q} pièces`, price: prices[i] })),
  });
add('enfant', 'enfant', 'child', 'Menu enfant', 700, ['Frites', 'Capri-Sun'], {
  variants: [
    { id: 'cheese', name: 'Cheese', price: 700 },
    { id: 'nuggets', name: '6 nuggets', price: 700 },
  ],
});
export const initialProducts = products;
export const initialSettings: Settings = {
  sauces: [],
  meats: [
    'Kebab',
    'Viande hachée',
    'Cordon bleu',
    'Nuggets',
    'Tenders',
    'Curry',
    'Escalope',
    'Merguez',
  ],
  supplements: [
    'Cheddar',
    'Kiri',
    'Boursin',
    'Raclette',
    'Chèvre',
    'Œuf',
    'Galette de pommes de terre',
    'Lardon',
    'Bacon',
    'Mozza',
  ].map((name, i) => ({ id: `extra-${i}`, name, price: 150 })),
  gratins: ['Chèvre', 'Mozza', 'Raclette', 'Cheddar'].map((name, i) => ({
    id: `gratin-${i}`,
    name,
    price: 250,
  })),
  deliveryFee: null,
};
