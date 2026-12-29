import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { devisDetailSchema, totaliser } from '@devis/shared';
import type { DevisClient, Ligne } from '@devis/shared';
import { genererPdf, texteImprimable } from '../src/pdf';
import { envoyerWebhook, signer } from '../src/webhook';
import { demarrer } from './outils';

const devis = (lignes: Ligne[]): DevisClient => ({
  numero: 'D-2026-009', version: 1, statut: 'envoye', prestation: 'peinture', client: { nom: 'Camille Exemple', email: 'c@example.com' },
  lignes, remise: 10, tva: 10, totaux: totaliser(lignes, 10, 10), creeLe: '2026-12-29T10:00:00.000Z',
  envoyeLe: '2026-12-29T10:00:00.000Z', expireLe: '2027-01-28T10:00:00.000Z', reponduLe: null, signataire: null,
});
const pages = (pdf: Buffer) => pdf.toString('latin1').match(/\/Type \/Page\b(?!s)/g)?.length ?? 0;

describe('PDF', () => {
  it('tient sur une page pour un devis simple', async () => {
    const pdf = await genererPdf(devis([{ libelle: 'Peinture', quantite: 40, unite: 'm²', prixUnitaireCentimes: 2_200 }]));
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pages(pdf)).toBe(1);
  });
  it('garde les lettres d’Europe et remplace ce que la police ne sait pas écrire', () => {
    expect(texteImprimable('Zoé Łukasz Ελένη 😀 李, 25 m²')).toBe('Zoé Łukasz Ελένη ? ?, 25 m²');
  });
  it('passe à la page suivante avec 30 lignes longues, sans page vide', async () => {
    const lignes = Array.from({ length: 30 }, () => ({ libelle: 'Préparation détaillée '.repeat(9).trim(), quantite: 1.25, unite: 'h' as const, prixUnitaireCentimes: 4_000 }));
    const n = pages(await genererPdf(devis(lignes)));
    expect(n).toBeGreaterThan(1);
    expect(n).toBeLessThan(5);
  });
});

describe('webhook', () => {
  const fermer: (() => void)[] = [];
  afterEach(() => { fermer.splice(0).forEach((f) => { f(); }); });
  const recepteur = async (repondre: boolean) => {
    const recus: { corps: string; signature: string | undefined }[] = [];
    const serveur = createServer((req, res) => {
      let corps = '';
      req.on('data', (m: Buffer) => { corps += m.toString(); });
      req.on('end', () => { recus.push({ corps, signature: req.headers['x-devis-signature']?.toString() }); if (repondre) res.end('ok'); });
    });
    await new Promise<void>((r) => serveur.listen(0, '127.0.0.1', r));
    fermer.push(() => { serveur.closeAllConnections(); serveur.close(); });
    return { recus, url: `http://127.0.0.1:${(serveur.address() as AddressInfo).port}/` };
  };

  it('signe le corps exact', async () => {
    expect(signer('{"a":1}', 'secret')).toBe(`sha256=${createHmac('sha256', 'secret').update('{"a":1}').digest('hex')}`);
  });
  it('abandonne après le délai sans lever d’erreur', async () => {
    const { url } = await recepteur(false);
    expect(await envoyerWebhook({ url, secret: 's' }, { evenement: 'devis.envoye' }, 100)).toBe(false);
    expect(await envoyerWebhook({ url: 'http://127.0.0.1:1/', secret: 's' }, { evenement: 'devis.envoye' }, 100)).toBe(false);
  });
  it('prévient à l’envoi sans retarder la réponse', async () => {
    const { url, recus } = await recepteur(false);
    const ctx = await demarrer({ webhook: { url, secret: 'secret-de-test' } });
    try {
      const v = ctx.visiteur();
      await v('POST', '/api/espaces');
      const r = await v('POST', '/api/demandes', {
        demande: { prestation: 'salle_deau', surface: 4, doucheItalienne: false, meubleVasque: false, logementPlusDeDeuxAns: true },
        client: { nom: 'Camille', email: 'c@example.com' },
      });
      const { id } = devisDetailSchema.parse(r.json);
      const debut = Date.now();
      expect((await v('POST', `/api/devis/${id}/envoyer`, { revision: 0 })).statut).toBe(200);
      expect(Date.now() - debut).toBeLessThan(2_000);
      await expect.poll(() => recus.length).toBe(1);
      const recu = recus[0];
      expect(recu?.signature).toBe(signer(recu?.corps ?? '', 'secret-de-test'));
      expect(JSON.parse(recu?.corps ?? '{}')).toMatchObject({ evenement: 'devis.envoye', emisLe: '2026-12-29T10:00:00.000Z', devis: { numero: 'D-2026-009', client: { email: 'c@example.com' } } });
    } finally { await ctx.arreter(); }
  });
});
