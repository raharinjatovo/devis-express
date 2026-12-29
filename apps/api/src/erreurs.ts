import type { ErrorRequestHandler } from 'express';
import { z } from 'zod';
import type { CodeErreur, Erreur } from '@devis/shared';

const STATUTS: Record<CodeErreur, number> = {
  ESPACE_ABSENT: 401, ESPACE_EXPIRE: 410, INTROUVABLE: 404, STATUT_INVALIDE: 409, VERSION_PERIMEE: 409, DEVIS_MODIFIE: 409, DEJA_REPONDU: 409,
  DEVIS_EXPIRE: 409, VALIDATION: 422, LIMITE_DEVIS: 429, TROP_DE_REQUETES: 429, DEMO_COMPLETE: 503, INTERNE: 500,
};
const MESSAGES: Record<CodeErreur, string> = {
  ESPACE_ABSENT: 'Ouvrez d’abord un espace de démonstration.',
  ESPACE_EXPIRE: 'Votre espace de démonstration a expiré après 24 heures.',
  INTROUVABLE: 'Ce devis est introuvable. La démonstration a peut-être expiré.',
  STATUT_INVALIDE: 'Cette action n’est pas possible dans l’état actuel du devis.',
  VERSION_PERIMEE: 'Ce devis a été modifié. Rechargez la page pour voir la dernière version.',
  DEVIS_MODIFIE: 'Ce devis a été modifié dans une autre fenêtre. Rechargez-le avant de continuer.',
  DEJA_REPONDU: 'Une réponse a déjà été enregistrée pour ce devis.',
  DEVIS_EXPIRE: 'La date de validité de ce devis est dépassée.',
  VALIDATION: 'Certaines informations sont à corriger.',
  LIMITE_DEVIS: 'Cet espace contient déjà 50 devis, le maximum de la démonstration.',
  TROP_DE_REQUETES: 'Trop de requêtes. Patientez un instant, puis réessayez.',
  DEMO_COMPLETE: 'La démonstration est très demandée. Réessayez un peu plus tard.',
  INTERNE: 'Un problème est survenu de notre côté. Réessayez dans un instant.',
};

export class ErreurApi extends Error {
  constructor(readonly code: CodeErreur, readonly champs?: Record<string, string>) { super(MESSAGES[code]); }
}

export function corpsErreur(code: CodeErreur, champs?: Record<string, string>): { statut: number; corps: Erreur } {
  return { statut: STATUTS[code], corps: { code, message: MESSAGES[code], ...(champs ? { champs } : {}) } };
}

export function valider<S extends z.ZodType>(schema: S, valeur: unknown): z.output<S> {
  const resultat = schema.safeParse(valeur);
  if (resultat.success) return resultat.data;
  const champs: Record<string, string> = {};
  for (const probleme of resultat.error.issues) champs[probleme.path.join('.')] ??= probleme.message;
  throw new ErreurApi('VALIDATION', champs);
}

const estErreurDeLecture = (e: unknown): e is Error & { status: number } =>
  e instanceof Error && 'status' in e && typeof e.status === 'number' && e.status >= 400 && e.status < 500;

export const gestionErreurs: ErrorRequestHandler = (erreur: unknown, _req, res, suite) => {
  if (res.headersSent) { suite(erreur); return; }
  let reponse;
  if (erreur instanceof ErreurApi) reponse = corpsErreur(erreur.code, erreur.champs);
  else if (estErreurDeLecture(erreur)) reponse = corpsErreur(erreur.status === 404 ? 'INTROUVABLE' : 'VALIDATION');
  else { console.error('Erreur interne', erreur); reponse = corpsErreur('INTERNE'); }
  res.status(reponse.statut).json(reponse.corps);
};
