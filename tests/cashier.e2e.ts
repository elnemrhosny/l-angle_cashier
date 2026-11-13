import { test, expect } from '@playwright/test';
test('cashier: customize, pay, persist, print and report', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'À vous de composer.' })).toBeVisible();
  await page.screenshot({ path: 'test-results/cashier-home.png', fullPage: true });
  await page.getByRole('button', { name: 'Tacos', exact: true }).click();
  await page.getByRole('button', { name: /Tacos 2 viandes/ }).click();
  const modal = page.getByRole('dialog');
  await modal.getByRole('button', { name: 'Ajouter Kebab', exact: true }).click({ clickCount: 2 });
  await modal
    .getByRole('button', { name: 'Ajouter Cheddar', exact: true })
    .click({ clickCount: 2 });
  await modal.getByRole('button', { name: 'Raclette + 2,50 €' }).click();
  await modal.getByLabel('Instructions').fill('Bien chaud, merci');
  await page.screenshot({ path: 'test-results/taco-customizer.png', fullPage: true });
  await modal.getByRole('button', { name: /Ajouter à la commande/ }).click();
  await expect(page.locator('.cart-total')).toContainText('14,40');
  await page.getByRole('button', { name: 'Passer au règlement' }).click();
  await page.getByLabel('Montant reçu (€)').fill('20');
  await expect(page.locator('.change')).toContainText('5,60');
  await page.getByRole('button', { name: 'Valider et envoyer en cuisine' }).click();
  await expect(page.locator('.receipt')).toContainText('2 × Kebab');
  await expect(page.locator('.receipt')).toContainText('SANS FRITES');
  await expect(page.locator('.receipt')).toContainText('Bien chaud, merci');
  await page.getByRole('button', { name: 'Bon cuisine', exact: true }).click();
  await expect(page.locator('.receipt')).toContainText('BON CUISINE');
  await page.screenshot({ path: 'test-results/kitchen-ticket.png', fullPage: true });
  await page.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await page.reload();
  await page.getByRole('button', { name: 'Commandes', exact: true }).click();
  await expect(page.locator('.data-table tbody tr').first()).toContainText('14,40');
  await page.getByRole('button', { name: 'Chiffre d’affaires', exact: true }).click();
  await expect(page.getByText('Accès caisse · sept derniers jours')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cette année', exact: true })).toHaveCount(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exporter en PDF' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  await page.screenshot({ path: 'test-results/reports.png', fullPage: true });
  expect(errors).toEqual([]);
});
test('administration preserves the basket and manages products behind a password', async ({
  page,
}) => {
  await page.goto('/');
  await page
    .getByRole('button', { name: /Cheese Burger/ })
    .first()
    .click();
  await page.getByRole('button', { name: /Ajouter à la commande/ }).click();
  await page.getByRole('button', { name: 'Administration', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Créer le compte administrateur' })).toBeVisible();
  await page.getByLabel('Mot de passe', { exact: true }).fill('restaurant-test-49');
  await page.getByLabel('Confirmer le mot de passe').fill('restaurant-test-49');
  await page.getByRole('button', { name: 'Créer et continuer' }).click();
  await expect(page.getByRole('heading', { name: 'Administration', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Modifier Cheese Burger', exact: true }).click();
  await page.getByLabel('Prix de base (€)').fill('6.8');
  await page.getByRole('button', { name: 'Enregistrer l’article' }).click();
  await page.getByRole('button', { name: 'Choix & livraison' }).click();
  await page
    .getByLabel('Sauces supplémentaires (une par ligne)')
    .fill('Blanche\nAlgérienne\nSamouraï');
  await page.getByLabel('Tarif fixe de livraison (€)').fill('2.5');
  await page.getByRole('button', { name: 'Enregistrer les paramètres' }).click();
  await expect(page.getByText('Paramètres enregistrés.')).toBeVisible();
  await page.screenshot({ path: 'test-results/admin-options.png', fullPage: true });
  await page.getByRole('button', { name: 'Quitter l’administration' }).click();
  await expect(page.locator('.cart-line-title')).toContainText('Cheese Burger');
  await page.getByRole('button', { name: 'Administration', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Accès administration' })).toBeVisible();
});
