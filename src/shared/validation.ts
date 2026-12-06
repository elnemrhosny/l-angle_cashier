import { z } from 'zod';
export const choicesSchema = z
  .object({
    meats: z.array(z.string()).max(4),
    vegetables: z.array(z.string()).max(4),
    sauceMode: z.enum(['default', 'none', 'custom']),
    sauces: z.array(z.string()).max(2),
    fries: z.boolean(),
    cheeseSauce: z.boolean(),
    supplements: z.record(z.string(), z.number().int().min(0).max(20)),
    gratin: z.string(),
    removed: z.array(z.string()).max(20),
    variant: z.string(),
  })
  .strict();
export const lineSchema = z
  .object({
    key: z.string().min(1).max(100),
    productId: z.string(),
    quantity: z.number().int().min(1).max(99),
    choices: choicesSchema,
    note: z.string().max(500),
  })
  .strict();
export const orderSchema = z
  .object({
    requestId: z.uuid(),
    expectedTotal: z.number().int().positive(),
    lines: z.array(lineSchema).min(1).max(100),
    channel: z.enum(['sur_place', 'emporter', 'livraison']),
    method: z.enum(['cash', 'card']),
    payLater: z.boolean(),
    cardApproved: z.boolean(),
    tendered: z.number().int().min(0).max(10000000),
    customer: z
      .object({
        name: z.string().trim().max(120),
        phone: z.string().trim().max(40),
        address: z.string().trim().max(500),
      })
      .nullable(),
  })
  .strict();
export const reportSchema = z
  .object({
    from: z.iso.date(),
    to: z.iso.date(),
    method: z.enum(['all', 'cash', 'card']),
    channel: z.enum(['all', 'sur_place', 'emporter', 'livraison']),
  })
  .strict();
export const productSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
    category: z.string().min(1),
    kind: z.enum([
      'burger',
      'sandwich',
      'taco',
      'plate',
      'pizza',
      'family',
      'signature',
      'crepe',
      'panini',
      'sharing',
      'child',
      'salad',
      'pastry',
      'couscous',
      'fries',
    ]),
    name: z.string().trim().min(1).max(100),
    price: z.number().int().min(0).max(100000),
    recipe: z.array(z.string().trim().min(1).max(80)).max(25),
    defaultSauce: z.string().max(80).optional(),
    meatCount: z.number().int().min(0).max(4).optional(),
    variants: z
      .array(
        z.object({
          id: z.string().min(1).max(50),
          name: z.string().trim().min(1).max(80),
          price: z.number().int().min(0).max(100000),
        }),
      )
      .max(12),
    archived: z.boolean(),
  })
  .strict();
const options = z.array(z.string().trim().min(1).max(80)).max(50);
const extras = z
  .array(
    z.object({
      id: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
      name: z.string().trim().min(1).max(80),
      price: z.number().int().min(0).max(10000),
    }),
  )
  .max(50);
export const settingsSchema = z
  .object({
    sauces: options,
    meats: options.min(1),
    supplements: extras,
    gratins: extras,
    deliveryFee: z.number().int().min(0).max(10000).nullable(),
  })
  .strict();
