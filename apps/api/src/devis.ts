import { randomBytes } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { estimer, evenementSchema, ligneSchema, statutEffectif, totaliser } from '@devis/shared';
import type {
  Acceptation, DevisClient, DevisDetail, Evenement, Ligne, Modification, NouvelleDemande, Prestation, Refus, Statut, StatutAffiche, Tableau, VueClient,
} from '@devis/shared';
import { transaction } from './db';
import { ErreurApi } from './erreurs';

export const DEVIS_MAX = 50;
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const JETON = /^[\w-]{32}$/;
type Db = Pool | PoolClient;

interface DevisRow {
  id: string; numero: string; version: number; revision: number; statut: Statut; jeton: string | null; client_nom: string; client_email: string;
  prestation: Prestation; remise: number; tva: number; validite_jours: number; cree_le: Date; envoye_le: Date | null;
  expire_le: Date | null; repondu_le: Date | null; signataire: string | null; motif_refus: string | null;
}
interface LigneRow { devis_id: string; libelle: string; quantite: string; unite: string; prix_unitaire_centimes: number }

const versLigne = (r: LigneRow): Ligne =>
  ligneSchema.parse({ libelle: r.libelle, quantite: Number(r.quantite), unite: r.unite, prixUnitaireCentimes: r.prix_unitaire_centimes });
const iso = (d: Date | null) => d?.toISOString() ?? null;

function versClient(d: DevisRow, lignes: Ligne[], maintenant: Date): DevisClient {
  return {
    numero: d.numero, version: d.version, statut: statutEffectif(d.statut, d.expire_le, maintenant), prestation: d.prestation,
    client: { nom: d.client_nom, email: d.client_email }, lignes, remise: d.remise, tva: d.tva, totaux: totaliser(lignes, d.remise, d.tva),
    creeLe: d.cree_le.toISOString(), envoyeLe: iso(d.envoye_le), expireLe: iso(d.expire_le), reponduLe: iso(d.repondu_le), signataire: d.signataire,
  };
}

async function lireLignes(db: Db, id: string): Promise<Ligne[]> {
  return (await db.query<LigneRow>('SELECT * FROM lignes_devis WHERE devis_id = $1 ORDER BY position', [id])).rows.map(versLigne);
}

async function detail(db: Db, d: DevisRow, maintenant: Date): Promise<DevisDetail> {
  const lignes = await lireLignes(db, d.id);
  const { rows } = await db.query<{ type: string; detail: string; cree_le: Date }>('SELECT type, detail, cree_le FROM evenements WHERE devis_id = $1 ORDER BY id', [d.id]);
  return {
    ...versClient(d, lignes, maintenant), id: d.id, revision: d.revision, validiteJours: d.validite_jours, jeton: d.jeton, motifRefus: d.motif_refus,
    evenements: rows.map((e) => evenementSchema.parse({ type: e.type, detail: e.detail, creeLe: e.cree_le.toISOString() })),
  };
}

async function trouver(db: Db, espace: string, id: string, verrou = false): Promise<DevisRow> {
  if (!UUID.test(id)) throw new ErreurApi('INTROUVABLE');
  const { rows } = await db.query<DevisRow>(`SELECT * FROM devis WHERE id = $1 AND espace_id = $2 ${verrou ? 'FOR UPDATE' : ''}`, [id, espace]);
  if (!rows[0]) throw new ErreurApi('INTROUVABLE');
  return rows[0];
}

async function trouverParJeton(db: Db, jeton: string, maintenant: Date, verrou = false): Promise<DevisRow> {
  if (!JETON.test(jeton)) throw new ErreurApi('INTROUVABLE');
  const { rows } = await db.query<DevisRow>(
    `SELECT d.* FROM devis d JOIN espaces e ON e.id = d.espace_id WHERE d.jeton = $1 AND e.expire_le > $2 ${verrou ? 'FOR UPDATE OF d' : ''}`, [jeton, maintenant]);
  if (!rows[0]) throw new ErreurApi('INTROUVABLE');
  return rows[0];
}

export async function ecrireLignes(db: PoolClient, id: string, lignes: readonly Ligne[]): Promise<void> {
  await db.query('DELETE FROM lignes_devis WHERE devis_id = $1', [id]);
  await db.query(
    `INSERT INTO lignes_devis (devis_id, position, libelle, quantite, unite, prix_unitaire_centimes)
     SELECT $1, * FROM unnest($2::int[], $3::text[], $4::numeric[], $5::text[], $6::int[])`,
    [id, lignes.map((_, i) => i), lignes.map((l) => l.libelle), lignes.map((l) => l.quantite), lignes.map((l) => l.unite), lignes.map((l) => l.prixUnitaireCentimes)]);
}

export async function noter(db: PoolClient, id: string, type: Evenement['type'], le: Date, texte = ''): Promise<void> {
  await db.query('INSERT INTO evenements (devis_id, type, detail, cree_le) VALUES ($1, $2, $3, $4)', [id, type, texte, le]);
}

export const nouveauJeton = () => randomBytes(24).toString('base64url');

/** Le verrou sur l'espace garantit des numéros uniques et le respect de la limite. */
export async function insererDemande(db: PoolClient, espace: string, saisie: NouvelleDemande, le: Date): Promise<DevisRow> {
  await db.query('SELECT 1 FROM espaces WHERE id = $1 FOR UPDATE', [espace]);
  const { rows: compte } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM devis WHERE espace_id = $1', [espace]);
  const n = compte[0]?.n ?? 0;
  if (n >= DEVIS_MAX) throw new ErreurApi('LIMITE_DEVIS');
  const { lignes, tva } = estimer(saisie.demande);
  const { rows } = await db.query<DevisRow>(
    `INSERT INTO devis (espace_id, numero, client_nom, client_email, demande, prestation, tva, cree_le)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [espace, `D-${le.getUTCFullYear()}-${String(n + 1).padStart(3, '0')}`, saisie.client.nom, saisie.client.email, saisie.demande, saisie.demande.prestation, tva, le]);
  const devis = rows[0];
  if (!devis) throw new Error('Insertion sans résultat');
  await ecrireLignes(db, devis.id, lignes);
  await noter(db, devis.id, 'demande', le);
  return devis;
}

export function creerDemande(pool: Pool, espace: string, saisie: NouvelleDemande, maintenant: Date): Promise<DevisDetail> {
  return transaction(pool, async (db) => detail(db, await insererDemande(db, espace, saisie, maintenant), maintenant));
}

export async function lireDevis(pool: Pool, espace: string, id: string, maintenant: Date): Promise<DevisDetail> {
  return detail(pool, await trouver(pool, espace, id), maintenant);
}

export async function lireTableau(pool: Pool, espace: string, maintenant: Date): Promise<Tableau> {
  const { rows } = await pool.query<DevisRow>('SELECT * FROM devis WHERE espace_id = $1 ORDER BY cree_le DESC, numero DESC', [espace]);
  const { rows: lignes } = await pool.query<LigneRow>('SELECT l.* FROM lignes_devis l JOIN devis d ON d.id = l.devis_id WHERE d.espace_id = $1', [espace]);
  const parDevis = Map.groupBy(lignes, (l) => l.devis_id);
  const devis = rows.map((d) => ({
    id: d.id, numero: d.numero, statut: statutEffectif(d.statut, d.expire_le, maintenant), prestation: d.prestation, clientNom: d.client_nom,
    ttcCentimes: totaliser((parDevis.get(d.id) ?? []).map(versLigne), d.remise, d.tva).ttcCentimes, creeLe: d.cree_le.toISOString(),
  }));
  const compter = (...statuts: StatutAffiche[]) => devis.filter((d) => statuts.includes(d.statut));
  const acceptes = compter('accepte');
  const reponses = acceptes.length + compter('refuse').length;
  return {
    devis,
    indicateurs: {
      accepteCentimes: acceptes.reduce((s, d) => s + d.ttcCentimes, 0), enAttente: compter('envoye', 'vu').length,
      tauxAcceptation: reponses ? Math.round((100 * acceptes.length) / reponses) : null,
    },
  };
}

export function modifierDevis(pool: Pool, espace: string, id: string, m: Modification, maintenant: Date): Promise<DevisDetail> {
  return transaction(pool, async (db) => {
    const d = await trouver(db, espace, id, true);
    if (d.statut !== 'nouveau') throw new ErreurApi('STATUT_INVALIDE');
    if (d.revision !== m.revision) throw new ErreurApi('DEVIS_MODIFIE');
    await db.query('UPDATE devis SET remise = $2, validite_jours = $3, revision = revision + 1 WHERE id = $1', [id, m.remise, m.validiteJours]);
    await ecrireLignes(db, id, m.lignes);
    return detail(db, await trouver(db, espace, id), maintenant);
  });
}

export function envoyerDevis(pool: Pool, espace: string, id: string, revision: number, maintenant: Date): Promise<DevisDetail> {
  return transaction(pool, async (db) => {
    const d = await trouver(db, espace, id, true);
    if (d.statut !== 'nouveau') throw new ErreurApi('STATUT_INVALIDE');
    if (d.revision !== revision) throw new ErreurApi('DEVIS_MODIFIE');
    const expireLe = new Date(maintenant.getTime() + d.validite_jours * 86_400_000);
    await db.query("UPDATE devis SET statut = 'envoye', jeton = coalesce(jeton, $2), envoye_le = $3, expire_le = $4 WHERE id = $1", [id, nouveauJeton(), maintenant, expireLe]);
    await noter(db, id, 'envoi', maintenant, `Version ${d.version}`);
    return detail(db, await trouver(db, espace, id), maintenant);
  });
}

export function corrigerDevis(pool: Pool, espace: string, id: string, maintenant: Date): Promise<DevisDetail> {
  return transaction(pool, async (db) => {
    const d = await trouver(db, espace, id, true);
    if (d.statut !== 'envoye' && d.statut !== 'vu') throw new ErreurApi('STATUT_INVALIDE');
    await db.query("UPDATE devis SET statut = 'nouveau', version = version + 1, envoye_le = NULL, expire_le = NULL WHERE id = $1", [id]);
    await noter(db, id, 'correction', maintenant, `Version ${d.version + 1}`);
    return detail(db, await trouver(db, espace, id), maintenant);
  });
}

export async function lireCommeClient(pool: Pool, jeton: string, maintenant: Date): Promise<VueClient> {
  const d = await trouverParJeton(pool, jeton, maintenant);
  return d.statut === 'nouveau' ? { enRevision: true } : { enRevision: false, devis: versClient(d, await lireLignes(pool, d.id), maintenant) };
}

export function marquerOuvert(pool: Pool, jeton: string, maintenant: Date): Promise<void> {
  return transaction(pool, async (db) => {
    const d = await trouverParJeton(db, jeton, maintenant, true);
    if (statutEffectif(d.statut, d.expire_le, maintenant) !== 'envoye') return;
    await db.query("UPDATE devis SET statut = 'vu' WHERE id = $1", [d.id]);
    await noter(db, d.id, 'ouverture', maintenant);
  });
}

export type Reponse = { type: 'acceptation'; saisie: Acceptation } | { type: 'refus'; saisie: Refus };

/** Le verrou de ligne fait qu'un double clic ne produit qu'une seule réponse. */
export function repondre(pool: Pool, jeton: string, r: Reponse, maintenant: Date): Promise<DevisClient> {
  return transaction(pool, async (db) => {
    const d = await trouverParJeton(db, jeton, maintenant, true);
    if (d.statut === 'accepte' || d.statut === 'refuse') throw new ErreurApi('DEJA_REPONDU');
    if (d.statut === 'nouveau' || d.version !== r.saisie.version) throw new ErreurApi('VERSION_PERIMEE');
    if (statutEffectif(d.statut, d.expire_le, maintenant) === 'expire') throw new ErreurApi('DEVIS_EXPIRE');
    if (r.type === 'acceptation') {
      await db.query("UPDATE devis SET statut = 'accepte', signataire = $2, repondu_le = $3 WHERE id = $1", [d.id, r.saisie.nom, maintenant]);
    } else {
      await db.query("UPDATE devis SET statut = 'refuse', motif_refus = nullif($2, ''), repondu_le = $3 WHERE id = $1", [d.id, r.saisie.motif, maintenant]);
    }
    await noter(db, d.id, r.type, maintenant, r.type === 'acceptation' ? r.saisie.nom : r.saisie.motif);
    return versClient(await trouverParJeton(db, jeton, maintenant), await lireLignes(db, d.id), maintenant);
  });
}
