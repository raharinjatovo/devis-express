import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Pool } from 'pg';
import { acceptationSchema, envoiSchema, modificationSchema, nouvelleDemandeSchema, refusSchema } from '@devis/shared';
import type { DevisClient } from '@devis/shared';
import type { Config } from './config';
import * as devis from './devis';
import { ErreurApi, corpsErreur, gestionErreurs, valider } from './erreurs';
import { DUREE_ESPACE_MS, creerEspace, verifierEspace } from './espaces';
import { genererPdf } from './pdf';
import { envoyerWebhook } from './webhook';
import type { MessageWebhook } from './webhook';

const COOKIE = 'devis_espace';
const lireCookie = (req: Request) =>
  req.headers.cookie?.split(';').map((c) => c.trim().split('=')).find(([nom]) => nom === COOKIE)?.[1];

export function creerApp({ pool, config, maintenant = () => new Date() }: { pool: Pool; config: Config; maintenant?: () => Date }): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req, res, suite) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
    });
    if (req.path !== '/' && !req.path.startsWith('/assets/')) res.set('X-Robots-Tag', 'noindex');
    suite();
  });

  const limiter = (limit: number, windowMs: number) => rateLimit({
    limit, windowMs, standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_req, res) => { const { statut, corps } = corpsErreur('TROP_DE_REQUETES'); res.status(statut).json(corps); },
  });
  const api = express.Router();

  api.use(limiter(config.limites.general, 60_000));
  api.get('/sante', async (_req, res) => { await pool.query('SELECT 1'); res.json({ etat: 'ok' }); });
  api.use((_req, res, suite) => { res.set('Cache-Control', 'no-store'); suite(); });
  api.use(express.json({ limit: '64kb' }));

  api.use(['/devis/:id/pdf', '/client/:jeton/pdf'], limiter(config.limites.pdf, 60_000));

  const espace = (req: Request) => verifierEspace(pool, lireCookie(req), maintenant());
  const prevenir = (evenement: MessageWebhook['evenement'], d: DevisClient, jeton: string) => {
    if (!config.webhook) return;
    void envoyerWebhook(config.webhook, {
      evenement, emisLe: maintenant().toISOString(),
      devis: { numero: d.numero, version: d.version, client: d.client, expireLe: d.expireLe, ttcCentimes: d.totaux.ttcCentimes, lien: `${config.urlPublique}/d/${jeton}` },
    });
  };
  const envoyerPdf = async (res: Response, d: DevisClient) => {
    const pdf = await genererPdf(d);
    res.type('application/pdf').set('Content-Disposition', `inline; filename="devis-${d.numero}.pdf"`).send(pdf);
  };

  api.post('/espaces', limiter(config.limites.espaces, DUREE_ESPACE_MS), async (_req, res) => {
    const id = await creerEspace(pool, maintenant(), config.limites.espacesMax);
    // Le cookie survit à l'espace, pour pouvoir expliquer l'expiration au visiteur.
    res.cookie(COOKIE, id, { httpOnly: true, secure: config.cookieSecurise, sameSite: 'lax', maxAge: 7 * DUREE_ESPACE_MS, path: '/' });
    res.status(201).json({ etat: 'ok' });
  });

  api.post('/demandes', async (req, res) => {
    const saisie = valider(nouvelleDemandeSchema, req.body);
    res.status(201).json(await devis.creerDemande(pool, await espace(req), saisie, maintenant()));
  });
  api.get('/devis', async (req, res) => { res.json(await devis.lireTableau(pool, await espace(req), maintenant())); });
  api.get('/devis/:id', async (req, res) => { res.json(await devis.lireDevis(pool, await espace(req), req.params.id, maintenant())); });
  api.put('/devis/:id', async (req, res) => {
    const saisie = valider(modificationSchema, req.body);
    res.json(await devis.modifierDevis(pool, await espace(req), req.params.id, saisie, maintenant()));
  });
  api.post('/devis/:id/envoyer', async (req, res) => {
    const { revision } = valider(envoiSchema, req.body);
    const d = await devis.envoyerDevis(pool, await espace(req), req.params.id, revision, maintenant());
    if (d.jeton) prevenir('devis.envoye', d, d.jeton);
    res.json(d);
  });
  api.post('/devis/:id/corriger', async (req, res) => { res.json(await devis.corrigerDevis(pool, await espace(req), req.params.id, maintenant())); });
  api.get('/devis/:id/pdf', async (req, res) => { await envoyerPdf(res, await devis.lireDevis(pool, await espace(req), req.params.id, maintenant())); });

  api.get('/client/:jeton', async (req, res) => { res.json(await devis.lireCommeClient(pool, req.params.jeton, maintenant())); });
  api.get('/client/:jeton/pdf', async (req, res) => {
    const vue = await devis.lireCommeClient(pool, req.params.jeton, maintenant());
    if (vue.enRevision) throw new ErreurApi('STATUT_INVALIDE');
    await envoyerPdf(res, vue.devis);
  });
  api.post('/client/:jeton/ouverture', async (req, res) => { await devis.marquerOuvert(pool, req.params.jeton, maintenant()); res.status(204).end(); });
  api.post('/client/:jeton/accepter', async (req, res) => {
    const d = await devis.repondre(pool, req.params.jeton, { type: 'acceptation', saisie: valider(acceptationSchema, req.body) }, maintenant());
    prevenir('devis.accepte', d, req.params.jeton);
    res.json(d);
  });
  api.post('/client/:jeton/refuser', async (req, res) => {
    const d = await devis.repondre(pool, req.params.jeton, { type: 'refus', saisie: valider(refusSchema, req.body) }, maintenant());
    prevenir('devis.refuse', d, req.params.jeton);
    res.json(d);
  });
  api.use(() => { throw new ErreurApi('INTROUVABLE'); });
  app.use('/api', api);

  const { dossierPublic } = config;
  if (dossierPublic && existsSync(dossierPublic)) {
    app.use('/assets', express.static(path.join(dossierPublic, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(dossierPublic));
    app.use((req, res, suite) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') { suite(); return; }
      res.sendFile('index.html', { root: path.resolve(dossierPublic) });
    });
  }
  app.use(gestionErreurs);
  return app;
}
