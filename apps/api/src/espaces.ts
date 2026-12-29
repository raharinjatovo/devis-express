import { randomBytes } from 'node:crypto';
import type { Pool } from 'pg';
import { transaction } from './db';
import { ErreurApi } from './erreurs';
import { ajouterExemples } from './exemples';

export const DUREE_ESPACE_MS = 24 * 3_600_000;

export async function creerEspace(pool: Pool, maintenant: Date, maximum: number): Promise<string> {
  const id = randomBytes(24).toString('base64url');
  await transaction(pool, async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext('devis-express-espaces'))");
    const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM espaces WHERE expire_le > $1', [maintenant]);
    if ((rows[0]?.n ?? 0) >= maximum) throw new ErreurApi('DEMO_COMPLETE');
    await db.query('INSERT INTO espaces (id, cree_le, expire_le) VALUES ($1, $2, $3)', [id, maintenant, new Date(maintenant.getTime() + DUREE_ESPACE_MS)]);
    await ajouterExemples(db, id, maintenant);
  });
  return id;
}

export async function verifierEspace(pool: Pool, id: string | undefined, maintenant: Date): Promise<string> {
  if (!id) throw new ErreurApi('ESPACE_ABSENT');
  const { rowCount } = await pool.query('SELECT 1 FROM espaces WHERE id = $1 AND expire_le > $2', [id, maintenant]);
  if (!rowCount) throw new ErreurApi('ESPACE_EXPIRE');
  return id;
}

export async function purgerEspaces(pool: Pool, maintenant: Date): Promise<number> {
  return (await pool.query('DELETE FROM espaces WHERE expire_le <= $1', [maintenant])).rowCount ?? 0;
}
