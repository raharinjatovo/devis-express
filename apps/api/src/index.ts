import pg from 'pg';
import { creerApp } from './app';
import { lireConfig } from './config';
import { migrer } from './db';
import { purgerEspaces } from './espaces';

const config = lireConfig(process.env);
const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 8 });
pool.on('error', (erreur) => { console.error('Connexion PostgreSQL perdue', erreur.message); });
await migrer(pool);

const purger = () => { purgerEspaces(pool, new Date()).catch((erreur: unknown) => { console.error('Purge impossible', erreur); }); };
purger();
const minuterie = setInterval(purger, 10 * 60_000);

const serveur = creerApp({ pool, config }).listen(config.port, () => { console.log(`Devis Express écoute sur le port ${config.port}`); });
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    clearInterval(minuterie);
    serveur.close(() => { void pool.end().then(() => process.exit(0)); });
    serveur.closeIdleConnections();
  });
}
