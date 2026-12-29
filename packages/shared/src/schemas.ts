import { z } from 'zod';
import { statutAfficheSchema } from './statuts';
import { BORNES } from './tarifs';

const entier = (bornes: { min: number; max: number }, unite: string) =>
  z.number({ error: 'Indiquez un nombre.' }).int('Indiquez un nombre entier.')
    .min(bornes.min, `Minimum ${bornes.min} ${unite}.`).max(bornes.max, `Maximum ${bornes.max} ${unite}.`);
/** Une seule ligne : espaces et caractères de contrôle deviennent un espace simple. */
const texte = (max: number, message: string) =>
  z.string({ error: message }).overwrite((s) => s.replace(/[\s\p{Cc}]+/gu, ' ').trim()).min(1, message).max(max, `${max} caractères au maximum.`);

const logementPlusDeDeuxAns = z.boolean();

export const demandeSchema = z.discriminatedUnion('prestation', [
  z.object({
    prestation: z.literal('peinture'), surface: entier(BORNES.peinture, 'm²'),
    etatMurs: z.enum(['bon', 'moyen', 'abime']), surfacePlafond: entier(BORNES.annexe, 'm²'), logementPlusDeDeuxAns,
  }),
  z.object({
    prestation: z.literal('sol'), surface: entier(BORNES.sol, 'm²'),
    revetement: z.enum(['stratifie', 'parquet', 'carrelage']), depose: z.boolean(),
    plinthes: entier(BORNES.annexe, 'ml'), logementPlusDeDeuxAns,
  }),
  z.object({
    prestation: z.literal('salle_deau'), surface: entier(BORNES.salle_deau, 'm²'),
    doucheItalienne: z.boolean(), meubleVasque: z.boolean(), logementPlusDeDeuxAns,
  }),
]);
export type Demande = z.infer<typeof demandeSchema>;
export type Prestation = Demande['prestation'];

export const LIBELLES_PRESTATION: Record<Prestation, string> = {
  peinture: 'Peinture intérieure', sol: 'Pose de sol', salle_deau: 'Salle d’eau',
};

export const clientSchema = z.object({
  nom: texte(80, 'Indiquez un nom.'),
  email: z.email('Indiquez une adresse e-mail valide.').max(120, '120 caractères au maximum.'),
});
export type Client = z.infer<typeof clientSchema>;

export const nouvelleDemandeSchema = z.object({ demande: demandeSchema, client: clientSchema });
export type NouvelleDemande = z.infer<typeof nouvelleDemandeSchema>;

export const UNITES = ['m²', 'ml', 'forfait', 'u', 'h'] as const;
export const ligneSchema = z.object({
  libelle: texte(200, 'Indiquez un libellé.'),
  quantite: z.number({ error: 'Indiquez une quantité.' }).min(0.01, 'La quantité doit être supérieure à zéro.')
    .max(10_000, 'Maximum 10 000.')
    .refine((q) => Math.abs(q * 100 - Math.round(q * 100)) < 1e-6, 'Deux décimales au maximum.'),
  unite: z.enum(UNITES),
  prixUnitaireCentimes: z.number({ error: 'Indiquez un prix.' }).int('Deux décimales au maximum.')
    .min(0, 'Le prix ne peut pas être négatif.').max(10_000_000, 'Maximum 100 000 €.'),
});
export type Ligne = z.infer<typeof ligneSchema>;

export const modificationSchema = z.object({
  lignes: z.array(ligneSchema).min(1, 'Gardez au moins une ligne.').max(30, '30 lignes au maximum.'),
  remise: z.number({ error: 'Indiquez une remise.' }).int('Indiquez un nombre entier.').min(0, 'Minimum 0 %.').max(30, 'Maximum 30 %.'),
  validiteJours: z.number({ error: 'Indiquez une durée.' }).int('Indiquez un nombre entier.').min(1, 'Minimum 1 jour.').max(90, 'Maximum 90 jours.'),
  revision: z.number().int().min(0),
});
/** « revision » : numéro de la dernière sauvegarde affichée, pour refuser d'agir sur un contenu dépassé. */
export const envoiSchema = modificationSchema.pick({ revision: true });
export type Modification = z.infer<typeof modificationSchema>;

export const acceptationSchema = z.object({
  nom: texte(80, 'Indiquez votre nom.'),
  accord: z.literal(true, { error: 'Cochez la case pour accepter le devis.' }),
  version: z.number().int().positive(),
});
export type Acceptation = z.infer<typeof acceptationSchema>;

export const refusSchema = z.object({
  motif: z.string().overwrite((s) => s.replace(/[^\P{Cc}\n]/gu, '').trim()).max(500, '500 caractères au maximum.').default(''),
  version: z.number().int().positive(),
});
export type Refus = z.infer<typeof refusSchema>;

/* Réponses de l'API */
export const totauxSchema = z.object({
  brutCentimes: z.number().int(), remiseCentimes: z.number().int(), htCentimes: z.number().int(),
  tvaCentimes: z.number().int(), ttcCentimes: z.number().int(),
});
export type Totaux = z.infer<typeof totauxSchema>;

const dateIso = z.iso.datetime();
const devisCommunSchema = z.object({
  numero: z.string(), version: z.number().int(), statut: statutAfficheSchema, prestation: z.enum(['peinture', 'sol', 'salle_deau']),
  client: z.object({ nom: z.string(), email: z.string() }), lignes: z.array(ligneSchema),
  remise: z.number().int(), tva: z.number().int(), totaux: totauxSchema, creeLe: dateIso,
  envoyeLe: dateIso.nullable(), expireLe: dateIso.nullable(), reponduLe: dateIso.nullable(), signataire: z.string().nullable(),
});

export const devisClientSchema = devisCommunSchema;
export type DevisClient = z.infer<typeof devisClientSchema>;

export const evenementSchema = z.object({
  type: z.enum(['demande', 'envoi', 'ouverture', 'correction', 'acceptation', 'refus']), creeLe: dateIso, detail: z.string(),
});
export type Evenement = z.infer<typeof evenementSchema>;

export const devisDetailSchema = devisCommunSchema.extend({
  id: z.uuid(), revision: z.number().int(), validiteJours: z.number().int(), jeton: z.string().nullable(), motifRefus: z.string().nullable(),
  evenements: z.array(evenementSchema),
});
export type DevisDetail = z.infer<typeof devisDetailSchema>;

export const devisResumeSchema = z.object({
  id: z.uuid(), numero: z.string(), statut: statutAfficheSchema, prestation: z.enum(['peinture', 'sol', 'salle_deau']),
  clientNom: z.string(), ttcCentimes: z.number().int(), creeLe: dateIso,
});
export type DevisResume = z.infer<typeof devisResumeSchema>;

export const tableauSchema = z.object({
  devis: z.array(devisResumeSchema),
  indicateurs: z.object({ accepteCentimes: z.number().int(), enAttente: z.number().int(), tauxAcceptation: z.number().int().nullable() }),
});
export type Tableau = z.infer<typeof tableauSchema>;

export const vueClientSchema = z.discriminatedUnion('enRevision', [
  z.object({ enRevision: z.literal(true) }),
  z.object({ enRevision: z.literal(false), devis: devisClientSchema }),
]);
export type VueClient = z.infer<typeof vueClientSchema>;

export const codeErreurSchema = z.enum([
  'ESPACE_ABSENT', 'ESPACE_EXPIRE', 'INTROUVABLE', 'STATUT_INVALIDE', 'VERSION_PERIMEE', 'DEVIS_MODIFIE', 'DEJA_REPONDU', 'DEVIS_EXPIRE',
  'VALIDATION', 'LIMITE_DEVIS', 'TROP_DE_REQUETES', 'DEMO_COMPLETE', 'INTERNE',
]);
export type CodeErreur = z.infer<typeof codeErreurSchema>;
export const erreurSchema = z.object({
  code: codeErreurSchema, message: z.string(), champs: z.record(z.string(), z.string()).optional(),
});
export type Erreur = z.infer<typeof erreurSchema>;
