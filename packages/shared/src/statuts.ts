import { z } from 'zod';

export const statutSchema = z.enum(['nouveau', 'envoye', 'vu', 'accepte', 'refuse']);
export type Statut = z.infer<typeof statutSchema>;

export const statutAfficheSchema = z.enum([...statutSchema.options, 'expire']);
export type StatutAffiche = z.infer<typeof statutAfficheSchema>;

export const LIBELLES_STATUT: Record<StatutAffiche, string> = {
  nouveau: 'Nouveau', envoye: 'Envoyé', vu: 'Vu', accepte: 'Accepté', refuse: 'Refusé', expire: 'Expiré',
};

/** « Expiré » n'est jamais enregistré : il se déduit de la date de validité. */
export function statutEffectif(statut: Statut, expireLe: Date | null, maintenant: Date): StatutAffiche {
  const sansReponse = statut === 'envoye' || statut === 'vu';
  return sansReponse && expireLe !== null && expireLe <= maintenant ? 'expire' : statut;
}
