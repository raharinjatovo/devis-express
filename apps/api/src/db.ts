import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Pool, PoolClient } from 'pg';

const DOSSIER = fileURLToPath(new URL('../migrations/', import.meta.url));

export async function transaction<T>(pool: Pool, action: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const resultat = await action(db);
    await db.query('COMMIT');
    return resultat;
  } catch (erreur) {
    await db.query('ROLLBACK');
    throw erreur;
  } finally {
    db.release();
  }
}

/** Applique, dans l'ordre, les fichiers SQL qui ne l'ont pas encore été. */
export async function migrer(pool: Pool): Promise<void> {
  await transaction(pool, async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext('devis-express-migrations'))");
    await db.query('CREATE TABLE IF NOT EXISTS migrations (nom text PRIMARY KEY, le timestamptz NOT NULL DEFAULT now())');
    const faites = new Set((await db.query<{ nom: string }>('SELECT nom FROM migrations')).rows.map((r) => r.nom));
    for (const nom of (await readdir(DOSSIER)).filter((f) => f.endsWith('.sql')).sort()) {
      if (faites.has(nom)) continue;
      await db.query(await readFile(DOSSIER + nom, 'utf8'));
      await db.query('INSERT INTO migrations (nom) VALUES ($1)', [nom]);
    }
  });
}
