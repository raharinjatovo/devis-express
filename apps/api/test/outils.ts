import type { AddressInfo } from 'node:net';
import { createServer } from 'node:http';
import pg from 'pg';
import { creerApp } from '../src/app';
import type { Config } from '../src/config';
import { migrer } from '../src/db';

export const configTest: Config = {
  databaseUrl: process.env['TEST_DATABASE_URL'] ?? 'postgres://postgres:test@127.0.0.1:5544/devis_test',
  port: 0, cookieSecurise: false, dossierPublic: null, urlPublique: 'http://demo.test', webhook: null,
  limites: { general: 100_000, espaces: 100_000, pdf: 100_000, espacesMax: 2_000 },
};

export async function demarrer(surcharge: Partial<Config> = {}) {
  const config = { ...configTest, ...surcharge };
  const schema = `t_${Math.random().toString(36).slice(2)}`;
  const admin = new pg.Client({ connectionString: config.databaseUrl });
  await admin.connect();
  await admin.query(`CREATE SCHEMA ${schema}`);
  const pool = new pg.Pool({ connectionString: config.databaseUrl, options: `-c search_path=${schema}` });
  await migrer(pool);
  const horloge = { maintenant: new Date('2026-12-29T10:00:00Z') };
  const serveur = createServer(creerApp({ pool, config, maintenant: () => horloge.maintenant }));
  await new Promise<void>((resolve) => serveur.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;

  /** Un visiteur garde son cookie d'une requête à l'autre. */
  const visiteur = () => {
    let cookie = '';
    return async (methode: string, chemin: string, corps?: unknown) => {
      const reponse = await fetch(base + chemin, {
        method: methode,
        headers: { cookie, ...(corps === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
      });
      const recu = reponse.headers.get('set-cookie');
      if (recu) cookie = recu.split(';')[0] ?? '';
      const type = reponse.headers.get('content-type') ?? '';
      const json: unknown = type.includes('json') ? await reponse.json() : null;
      return { statut: reponse.status, json, entetes: reponse.headers, reponse };
    };
  };
  const arreter = async () => {
    await new Promise((resolve) => serveur.close(resolve));
    await pool.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  };
  return { base, pool, horloge, visiteur, arreter };
}
