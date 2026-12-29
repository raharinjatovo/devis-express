import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { devisDetailSchema, erreurSchema, tableauSchema, vueClientSchema } from '@devis/shared';
import type { DevisDetail } from '@devis/shared';
import { purgerEspaces } from '../src/espaces';
import { demarrer } from './outils';

type Contexte = Awaited<ReturnType<typeof demarrer>>;
type Visiteur = ReturnType<Contexte['visiteur']>;
let ctx: Contexte;
const DEPART = new Date('2026-12-29T10:00:00Z');
const JOUR = 86_400_000;

beforeAll(async () => { ctx = await demarrer(); });
afterAll(async () => { await ctx.arreter(); });
beforeEach(() => { ctx.horloge.maintenant = DEPART; });

const demande = {
  demande: { prestation: 'peinture', surface: 40, etatMurs: 'moyen', surfacePlafond: 0, logementPlusDeDeuxAns: true },
  client: { nom: 'Camille Exemple', email: 'camille@example.com' },
};
const code = (json: unknown) => erreurSchema.parse(json).code;
const nouveauVisiteur = async (): Promise<Visiteur> => {
  const v = ctx.visiteur();
  expect((await v('POST', '/api/espaces')).statut).toBe(201);
  return v;
};
const creer = async (v: Visiteur): Promise<DevisDetail> => {
  const r = await v('POST', '/api/demandes', demande);
  expect(r.statut).toBe(201);
  return devisDetailSchema.parse(r.json);
};
const envoyer = async (v: Visiteur, id: string) => {
  const { revision } = await lire(v, id);
  const devis = devisDetailSchema.parse((await v('POST', `/api/devis/${id}/envoyer`, { revision })).json);
  if (!devis.jeton) throw new Error('jeton absent');
  return { ...devis, jeton: devis.jeton };
};
const lire = async (v: Visiteur, id: string) => devisDetailSchema.parse((await v('GET', `/api/devis/${id}`)).json);
const acceptation = (version = 1) => ({ nom: 'Camille Exemple', accord: true, version });

describe('espace de démonstration', () => {
  it('répond à la sonde de santé', async () => {
    expect((await ctx.visiteur()('GET', '/api/sante')).statut).toBe(200);
  });
  it('crée huit exemples couvrant tous les statuts, avec un cookie protégé', async () => {
    const v = ctx.visiteur();
    const r = await v('POST', '/api/espaces');
    expect(r.entetes.get('set-cookie')).toMatch(/HttpOnly.*SameSite=Lax/i);
    const { devis, indicateurs } = tableauSchema.parse((await v('GET', '/api/devis')).json);
    expect(devis).toHaveLength(8);
    expect(new Set(devis.map((d) => d.statut))).toEqual(new Set(['nouveau', 'envoye', 'vu', 'accepte', 'refuse', 'expire']));
    const accepte = devis.filter((d) => d.statut === 'accepte');
    expect(indicateurs.accepteCentimes).toBe(accepte.reduce((s, d) => s + d.ttcCentimes, 0));
    expect(indicateurs.enAttente).toBe(devis.filter((d) => d.statut === 'envoye' || d.statut === 'vu').length);
    expect(indicateurs.tauxAcceptation).toBe(Math.round((100 * accepte.length) / (accepte.length + devis.filter((d) => d.statut === 'refuse').length)));
  });
  it('refuse sans cookie', async () => {
    const r = await ctx.visiteur()('GET', '/api/devis');
    expect([r.statut, code(r.json)]).toEqual([401, 'ESPACE_ABSENT']);
  });
  it('isole les visiteurs', async () => {
    const [a, b] = [await nouveauVisiteur(), await nouveauVisiteur()];
    const { id } = await creer(a);
    const essais = [
      b('GET', `/api/devis/${id}`), b('POST', `/api/devis/${id}/envoyer`, { revision: 0 }), b('POST', `/api/devis/${id}/corriger`), b('GET', `/api/devis/${id}/pdf`),
      b('PUT', `/api/devis/${id}`, { lignes: [{ libelle: 'x', quantite: 1, unite: 'u', prixUnitaireCentimes: 1 }], remise: 0, validiteJours: 30, revision: 0 }),
    ];
    for (const r of await Promise.all(essais)) expect(r.statut).toBe(404);
    expect((await lire(a, id)).statut).toBe('nouveau');
  });
  it('signale un espace expiré, coupe ses liens clients et le purge', async () => {
    const v = await nouveauVisiteur();
    const { jeton } = await envoyer(v, (await creer(v)).id);
    ctx.horloge.maintenant = new Date(DEPART.getTime() + JOUR + 1000);
    const r = await v('GET', '/api/devis');
    expect([r.statut, code(r.json)]).toEqual([410, 'ESPACE_EXPIRE']);
    expect((await v('GET', `/api/client/${jeton}`)).statut).toBe(404);
    expect(await purgerEspaces(ctx.pool, ctx.horloge.maintenant)).toBeGreaterThan(0);
    expect((await ctx.pool.query('SELECT 1 FROM devis')).rowCount).toBe(0);
  });
  it('refuse le 51e devis, même en rafale', async () => {
    const v = await nouveauVisiteur();
    const r = await Promise.all(Array.from({ length: 45 }, () => v('POST', '/api/demandes', demande)));
    expect(r.filter((x) => x.statut === 201)).toHaveLength(42);
    expect(r.filter((x) => x.statut === 429).map((x) => code(x.json))).toEqual(Array(3).fill('LIMITE_DEVIS'));
    const { devis } = tableauSchema.parse((await v('GET', '/api/devis')).json);
    expect(new Set(devis.map((d) => d.numero)).size).toBe(50);
  });
});

describe('demande', () => {
  it('recalcule le prix et ignore celui du navigateur', async () => {
    const v = await nouveauVisiteur();
    const r = await v('POST', '/api/demandes', { ...demande, lignes: [], totaux: { ttcCentimes: 1 }, demande: { ...demande.demande, prix: 1 } });
    expect(devisDetailSchema.parse(r.json).totaux.ttcCentimes).toBe(123_200);
  });
  it('détaille les champs invalides', async () => {
    const v = await nouveauVisiteur();
    const r = await v('POST', '/api/demandes', { demande: { ...demande.demande, surface: 2 }, client: { nom: '', email: 'faux' } });
    expect(r.statut).toBe(422);
    expect(erreurSchema.parse(r.json).champs).toEqual({
      'demande.surface': 'Minimum 5 m².', 'client.nom': 'Indiquez un nom.', 'client.email': 'Indiquez une adresse e-mail valide.',
    });
  });
  it('refuse un JSON illisible sans détail technique', async () => {
    const r = await fetch(`${ctx.base}/api/demandes`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
    expect([r.status, code(await r.json())]).toEqual([422, 'VALIDATION']);
  });
});

describe('cycle du devis', () => {
  it('va de la demande à l’acceptation', async () => {
    const v = await nouveauVisiteur();
    const { id, revision } = await creer(v);
    const lignes = [{ libelle: 'Travaux', quantite: 2.5, unite: 'h', prixUnitaireCentimes: 4_000 }];
    const modifie = devisDetailSchema.parse((await v('PUT', `/api/devis/${id}`, { lignes, remise: 10, validiteJours: 15, revision })).json);
    expect(modifie.totaux).toMatchObject({ brutCentimes: 10_000, htCentimes: 9_000, ttcCentimes: 9_900 });
    const { jeton, expireLe } = await envoyer(v, id);
    expect(jeton.length).toBeGreaterThanOrEqual(22);
    expect(expireLe).toBe(new Date(DEPART.getTime() + 15 * JOUR).toISOString());

    const client = ctx.visiteur();
    const vue = vueClientSchema.parse((await client('GET', `/api/client/${jeton}`)).json);
    expect(vue).toMatchObject({ enRevision: false, devis: { statut: 'envoye' } });
    expect(JSON.stringify(vue)).not.toContain(id);
    await client('POST', `/api/client/${jeton}/ouverture`);
    await client('POST', `/api/client/${jeton}/ouverture`);
    expect((await lire(v, id)).statut).toBe('vu');
    expect((await client('POST', `/api/client/${jeton}/accepter`, acceptation())).statut).toBe(200);
    const fin = await lire(v, id);
    expect([fin.statut, fin.signataire]).toEqual(['accepte', 'Camille Exemple']);
    expect(fin.evenements.map((e) => e.type)).toEqual(['demande', 'envoi', 'ouverture', 'acceptation']);
  });
  it('n’accepte qu’une fois malgré un double clic', async () => {
    const v = await nouveauVisiteur();
    const { id, jeton } = await envoyer(v, (await creer(v)).id);
    const r = await Promise.all([1, 2].map(() => v('POST', `/api/client/${jeton}/accepter`, acceptation())));
    expect(r.map((x) => x.statut).sort()).toEqual([200, 409]);
    expect(code(r.find((x) => x.statut === 409)?.json)).toBe('DEJA_REPONDU');
    expect((await lire(v, id)).evenements.filter((e) => e.type === 'acceptation')).toHaveLength(1);
  });
  it('exige la case cochée', async () => {
    const v = await nouveauVisiteur();
    const { jeton } = await envoyer(v, (await creer(v)).id);
    expect((await v('POST', `/api/client/${jeton}/accepter`, { ...acceptation(), accord: false })).statut).toBe(422);
  });
  it('enregistre un refus et son motif', async () => {
    const v = await nouveauVisiteur();
    const { id, jeton } = await envoyer(v, (await creer(v)).id);
    await v('POST', `/api/client/${jeton}/refuser`, { motif: 'Trop tard', version: 1 });
    expect(await lire(v, id)).toMatchObject({ statut: 'refuse', motifRefus: 'Trop tard' });
  });
  it('verrouille un devis envoyé', async () => {
    const v = await nouveauVisiteur();
    const { id, lignes, revision } = await envoyer(v, (await creer(v)).id);
    const r = await v('PUT', `/api/devis/${id}`, { lignes, remise: 5, validiteJours: 30, revision });
    expect([r.statut, code(r.json)]).toEqual([409, 'STATUT_INVALIDE']);
    expect((await v('POST', `/api/devis/${id}/envoyer`, { revision })).statut).toBe(409);
  });
  it('corrige, masque l’ancienne version, puis garde le même lien', async () => {
    const v = await nouveauVisiteur();
    const { id, jeton } = await envoyer(v, (await creer(v)).id);
    expect(devisDetailSchema.parse((await v('POST', `/api/devis/${id}/corriger`)).json)).toMatchObject({ statut: 'nouveau', version: 2 });
    expect((await v('GET', `/api/client/${jeton}`)).json).toEqual({ enRevision: true });
    expect((await v('GET', `/api/client/${jeton}/pdf`)).statut).toBe(409);
    expect(code((await v('POST', `/api/client/${jeton}/accepter`, acceptation(1))).json)).toBe('VERSION_PERIMEE');
    expect((await envoyer(v, id)).jeton).toBe(jeton);
    expect(code((await v('POST', `/api/client/${jeton}/accepter`, acceptation(1))).json)).toBe('VERSION_PERIMEE');
    expect((await v('POST', `/api/client/${jeton}/accepter`, acceptation(2))).statut).toBe(200);
    expect((await v('POST', `/api/devis/${id}/corriger`)).statut).toBe(409);
  });
  it('fait expirer un devis sans réponse, puis permet de le corriger', async () => {
    const v = await nouveauVisiteur();
    const { id, jeton } = await envoyer(v, (await creer(v)).id);
    await ctx.pool.query('UPDATE devis SET expire_le = $1 WHERE id = $2', [new Date(DEPART.getTime() - 1), id]);
    expect((await lire(v, id)).statut).toBe('expire');
    expect(code((await v('POST', `/api/client/${jeton}/accepter`, acceptation())).json)).toBe('DEVIS_EXPIRE');
    expect((await v('POST', `/api/devis/${id}/corriger`)).statut).toBe(200);
  });
  it.each(['pas-un-uuid', '00000000-0000-4000-8000-000000000000'])('répond 404 pour %s', async (id) => {
    const v = await nouveauVisiteur();
    expect((await v('GET', `/api/devis/${id}`)).statut).toBe(404);
  });
});

describe('défauts trouvés en relecture', () => {
  it('nettoie les caractères de contrôle au lieu d’échouer', async () => {
    const v = await nouveauVisiteur();
    const r = await v('POST', '/api/demandes', { ...demande, client: { nom: 'Camille\u0000\n  Exemple ', email: 'c@example.com' } });
    const devis = devisDetailSchema.parse(r.json);
    expect(devis.client.nom).toBe('Camille Exemple');
    const { jeton } = await envoyer(v, devis.id);
    expect((await v('POST', `/api/client/${jeton}/refuser`, { motif: 'Non\u0000\nmerci', version: 1 })).statut).toBe(200);
    expect((await lire(v, devis.id)).motifRefus).toBe('Non\nmerci');
    expect((await v('GET', '/api/client/%00')).statut).toBe(404);
  });
  it('refuse une quantité trop petite', async () => {
    const v = await nouveauVisiteur();
    const { id, revision } = await creer(v);
    const lignes = [{ libelle: 'x', quantite: 1e-9, unite: 'u', prixUnitaireCentimes: 1 }];
    expect((await v('PUT', `/api/devis/${id}`, { lignes, remise: 0, validiteJours: 30, revision })).statut).toBe(422);
  });
  it('n’envoie ni n’écrase un devis modifié dans un autre onglet', async () => {
    const v = await nouveauVisiteur();
    const { id, revision } = await creer(v);
    const lignes = [{ libelle: 'x', quantite: 1, unite: 'u', prixUnitaireCentimes: 100 }];
    const corps = { lignes, remise: 0, validiteJours: 30, revision };
    expect((await v('PUT', `/api/devis/${id}`, corps)).statut).toBe(200);
    expect(code((await v('PUT', `/api/devis/${id}`, corps)).json)).toBe('DEVIS_MODIFIE');
    expect(code((await v('POST', `/api/devis/${id}/envoyer`, { revision })).json)).toBe('DEVIS_MODIFIE');
    expect((await lire(v, id)).statut).toBe('nouveau');
  });
});

describe('limites', () => {
  it('annonce une démonstration complète puis limite les requêtes', async () => {
    const plein = await demarrer({ limites: { general: 3, espaces: 100, pdf: 100, espacesMax: 1 } });
    try {
      const v = plein.visiteur();
      expect((await v('POST', '/api/espaces')).statut).toBe(201);
      const r = await plein.visiteur()('POST', '/api/espaces');
      expect([r.statut, code(r.json)]).toEqual([503, 'DEMO_COMPLETE']);
      await v('GET', '/api/devis');
      const trop = await v('GET', '/api/devis');
      expect([trop.statut, code(trop.json)]).toEqual([429, 'TROP_DE_REQUETES']);
    } finally { await plein.arreter(); }
  });
});
