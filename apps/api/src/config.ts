import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().default(3000),
  COOKIE_SECURISE: z.enum(['true', 'false']).default('true'),
  DOSSIER_PUBLIC: z.string().optional(),
  URL_PUBLIQUE: z.url().default('http://localhost:3000'),
  WEBHOOK_URL: z.union([z.literal(''), z.url()]).default(''),
  WEBHOOK_SECRET: z.string().default(''),
});

export interface Config {
  databaseUrl: string; port: number; cookieSecurise: boolean; dossierPublic: string | null; urlPublique: string;
  webhook: { url: string; secret: string } | null;
  /** Requêtes par minute et par adresse (général, pdf), créations par heure (espaces), espaces simultanés. */
  limites: { general: number; espaces: number; pdf: number; espacesMax: number };
}

export function lireConfig(env: NodeJS.ProcessEnv): Config {
  const e = envSchema.parse(env);
  if (e.WEBHOOK_URL && e.WEBHOOK_SECRET.length < 16) throw new Error('WEBHOOK_SECRET doit contenir au moins 16 caractères.');
  return {
    databaseUrl: e.DATABASE_URL, port: e.PORT, cookieSecurise: e.COOKIE_SECURISE === 'true',
    dossierPublic: e.DOSSIER_PUBLIC ?? null, urlPublique: e.URL_PUBLIQUE.replace(/\/$/, ''),
    webhook: e.WEBHOOK_URL ? { url: e.WEBHOOK_URL, secret: e.WEBHOOK_SECRET } : null,
    limites: { general: 240, espaces: 20, pdf: 30, espacesMax: 2_000 },
  };
}
