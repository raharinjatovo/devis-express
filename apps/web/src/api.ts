import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { devisClientSchema, devisDetailSchema, erreurSchema, tableauSchema, vueClientSchema } from '@devis/shared';
import type { Acceptation, CodeErreur, Modification, NouvelleDemande, Refus } from '@devis/shared';

export class ErreurReponse extends Error {
  constructor(readonly code: CodeErreur | 'RESEAU', message: string, readonly champs: Record<string, string> = {}) { super(message); }
}

async function requete<S extends z.ZodType>(schema: S, methode: string, chemin: string, corps?: unknown): Promise<z.output<S>> {
  let reponse: Response;
  try {
    reponse = await fetch(`/api${chemin}`, {
      method: methode,
      ...(corps === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) }),
    });
  } catch {
    throw new ErreurReponse('RESEAU', 'Connexion impossible. Vérifiez votre accès à Internet, puis réessayez.');
  }
  const json: unknown = reponse.status === 204 ? undefined : await reponse.json().catch(() => null);
  if (!reponse.ok) {
    const erreur = erreurSchema.safeParse(json);
    throw erreur.success ? new ErreurReponse(erreur.data.code, erreur.data.message, erreur.data.champs)
      : new ErreurReponse('INTERNE', 'Le service ne répond pas correctement. Réessayez dans un instant.');
  }
  const lu = schema.safeParse(json);
  if (!lu.success) throw new ErreurReponse('INTERNE', 'La réponse du service est inattendue. Rechargez la page.');
  return lu.data;
}

let creation: Promise<unknown> | null = null;
/** Partagée entre appels simultanés, pour ne créer qu'un espace par visiteur. */
export const creerEspace = () =>
  (creation ??= requete(z.unknown(), 'POST', '/espaces').finally(() => { creation = null; }));

/** Un nouveau visiteur reçoit son espace sans avoir à le demander. */
async function avecEspace<S extends z.ZodType>(schema: S, methode: string, chemin: string, corps?: unknown, codes: readonly string[] = ['ESPACE_ABSENT']): Promise<z.output<S>> {
  try {
    return await requete(schema, methode, chemin, corps);
  } catch (erreur) {
    if (!(erreur instanceof ErreurReponse) || !codes.includes(erreur.code)) throw erreur;
    await creerEspace();
    return requete(schema, methode, chemin, corps);
  }
}

const id = encodeURIComponent;
export const api = {
  tableau: () => avecEspace(tableauSchema, 'GET', '/devis'),
  demander: (saisie: NouvelleDemande) => avecEspace(devisDetailSchema, 'POST', '/demandes', saisie, ['ESPACE_ABSENT', 'ESPACE_EXPIRE']),
  devis: (devis: string) => avecEspace(devisDetailSchema, 'GET', `/devis/${id(devis)}`),
  modifier: (devis: string, saisie: Modification) => avecEspace(devisDetailSchema, 'PUT', `/devis/${id(devis)}`, saisie),
  envoyer: (devis: string, revision: number) => avecEspace(devisDetailSchema, 'POST', `/devis/${id(devis)}/envoyer`, { revision }),
  corriger: (devis: string) => avecEspace(devisDetailSchema, 'POST', `/devis/${id(devis)}/corriger`),
  vueClient: (jeton: string) => requete(vueClientSchema, 'GET', `/client/${id(jeton)}`),
  ouvrir: (jeton: string) => requete(z.undefined(), 'POST', `/client/${id(jeton)}/ouverture`),
  accepter: (jeton: string, saisie: Acceptation) => requete(devisClientSchema, 'POST', `/client/${id(jeton)}/accepter`, saisie),
  refuser: (jeton: string, saisie: Refus) => requete(devisClientSchema, 'POST', `/client/${id(jeton)}/refuser`, saisie),
};

export const versErreur = (e: unknown) => e instanceof ErreurReponse ? e : new ErreurReponse('INTERNE', 'Un problème est survenu. Rechargez la page.');

export type Ressource<T> = { etat: 'chargement' } | { etat: 'erreur'; erreur: ErreurReponse } | { etat: 'pret'; valeur: T };

export function useRessource<T>(charger: () => Promise<T>) {
  const [ressource, setRessource] = useState<Ressource<T>>({ etat: 'chargement' });
  const [essai, setEssai] = useState(0);
  useEffect(() => {
    let actif = true;
    charger().then(
      (valeur) => { if (actif) setRessource({ etat: 'pret', valeur }); },
      (e: unknown) => { if (actif) setRessource({ etat: 'erreur', erreur: versErreur(e) }); });
    return () => { actif = false; };
  }, [charger, essai]);
  const recharger = useCallback(() => { setRessource({ etat: 'chargement' }); setEssai((n) => n + 1); }, []);
  const remplacer = useCallback((valeur: T) => { setRessource({ etat: 'pret', valeur }); }, []);
  return { ressource, recharger, remplacer };
}
