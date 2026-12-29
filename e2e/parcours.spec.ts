/// <reference lib="dom" />
import { expect, test } from '@playwright/test';
import type { Page, TestInfo } from '@playwright/test';

async function controler(page: Page, info: TestInfo, nom: string) {
  const depassement = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(depassement, `défilement horizontal sur « ${nom} »`).toBeLessThanOrEqual(0);
  await page.screenshot({ path: info.outputPath(`${nom}.png`), fullPage: true });
}

test('de la demande du prospect à l’accord du client', async ({ page }, info) => {
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));

  await page.goto('/');
  await page.getByRole('textbox', { name: 'Surface à peindre' }).fill('40');
  await page.getByRole('radio', { name: 'Moyen' }).check();
  await expect(page.getByText(/1\s232,00\s€/)).toBeVisible();
  await controler(page, info, '1-accueil');
  await page.getByRole('link', { name: 'Demander ce devis' }).click();

  await expect(page.getByRole('textbox', { name: 'Surface', exact: true })).toHaveValue('40');
  await controler(page, info, '2-demande');
  await page.getByRole('button', { name: 'Envoyer ma demande' }).click();
  await expect(page.getByRole('heading', { name: 'Votre demande est arrivée' })).toBeVisible();
  await controler(page, info, '3-envoyee');
  await page.getByRole('link', { name: 'Voir ce que reçoit l’entreprise' }).click();

  await page.getByLabel('Quantité').first().fill('42,5');
  await page.getByLabel('Remise en %').fill('10');
  await expect(page.getByText(/1\s163,25\s€/)).toBeVisible();
  await controler(page, info, '4-edition');
  await page.getByRole('button', { name: 'Envoyer au client' }).click();
  await expect(page.getByText('Le devis est prêt pour le client')).toBeVisible();
  await controler(page, info, '5-envoye');
  await page.getByRole('link', { name: 'Ouvrir comme le client' }).click();

  await page.getByRole('button', { name: 'Accepter le devis' }).click();
  await expect(page.getByText('Cochez la case pour accepter le devis.')).toBeVisible();
  await controler(page, info, '6-client');
  const lien = await page.getByRole('link', { name: 'Télécharger le PDF' }).getAttribute('href');
  const pdf = await page.request.get(lien ?? '');
  expect(pdf.headers()['content-type']).toContain('application/pdf');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Accepter le devis' }).click();
  await expect(page.getByText('Votre accord est enregistré')).toBeVisible();
  await controler(page, info, '7-accepte');

  await page.getByRole('link', { name: 'Voir le tableau de l’entreprise' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Camille Exemple' })).toContainText('Accepté');
  await controler(page, info, '8-tableau');
  expect(erreurs).toEqual([]);
});

test('signale une saisie illisible sans afficher NaN', async ({ page }) => {
  await page.goto('/demande');
  await page.getByRole('textbox', { name: 'Surface', exact: true }).fill('');
  await expect(page.getByText('Indiquez un nombre.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Envoyer ma demande' })).toBeDisabled();
  await page.getByRole('radio', { name: /Salle d’eau/ }).check();
  await expect(page.getByRole('textbox', { name: 'Surface', exact: true })).toHaveValue('4');
  await page.goto('/entreprise');
  await page.getByRole('link', { name: 'Omar Diallo' }).click();
  await page.getByLabel('Quantité').first().fill('');
  await expect(page.getByText('À corriger')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Envoyer au client' })).toBeDisabled();
  await expect(page.locator('body')).not.toContainText('NaN');
});

test('n’envoie pas un prix différent de celui affiché', async ({ page, context }) => {
  await page.goto('/entreprise');
  await page.getByRole('link', { name: 'Omar Diallo' }).click();
  await expect(page.getByRole('button', { name: 'Envoyer au client' })).toBeEnabled();
  const autre = await context.newPage();
  await autre.goto(page.url());
  await autre.getByLabel('Remise en %').fill('20');
  await autre.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(autre.getByText('Modifications enregistrées.')).toBeVisible();
  await page.getByRole('button', { name: 'Envoyer au client' }).click();
  await page.getByRole('button', { name: 'Recharger le devis' }).click();
  await expect(page.getByLabel('Remise en %')).toHaveValue('20');
});

test('repart d’un nouvel espace quand le précédent a disparu', async ({ page, context, baseURL }) => {
  const perdre = () => context.addCookies([{ name: 'devis_espace', value: 'espace-disparu', url: baseURL ?? '' }]);
  await page.goto('/entreprise');
  await page.getByRole('link', { name: 'Omar Diallo' }).click();
  await expect(page.getByRole('button', { name: 'Envoyer au client' })).toBeEnabled();
  await perdre();
  await page.getByRole('button', { name: 'Envoyer au client' }).click();
  await page.getByRole('button', { name: 'Recommencer la démonstration' }).click();
  await expect(page.getByRole('heading', { name: 'Atelier Horizon' })).toBeVisible();
  await page.goto('/demande');
  await perdre();
  await page.getByRole('button', { name: 'Envoyer ma demande' }).click();
  await expect(page.getByRole('heading', { name: 'Votre demande est arrivée' })).toBeVisible();
});

test('explique au client que son devis est en révision', async ({ page }) => {
  await page.goto('/entreprise');
  await page.getByRole('link', { name: 'Inès Carpentier' }).click();
  const lien = await page.getByRole('textbox', { name: 'Lien du client' }).inputValue();
  await page.getByRole('button', { name: 'Corriger le devis' }).click();
  await expect(page.getByRole('button', { name: 'Envoyer au client' })).toBeVisible();
  await page.goto(lien);
  await expect(page.getByRole('heading', { name: 'Devis en cours de révision' })).toBeVisible();
});
