import type { PoolClient } from 'pg';
import type { Demande, Statut } from '@devis/shared';
import { insererDemande, noter, nouveauJeton } from './devis';

interface Exemple { nom: string; jours: number; demande: Demande; statut: Statut; expire?: true; motif?: string }
const ancien = { logementPlusDeDeuxAns: true };

/** Personnes fictives. « jours » : ancienneté de la demande. Du plus ancien au plus récent. */
const EXEMPLES: Exemple[] = [
  { nom: 'Hélène Marchand', jours: 41, statut: 'vu', expire: true, demande: { prestation: 'peinture', surface: 65, etatMurs: 'moyen', surfacePlafond: 24, ...ancien } },
  { nom: 'Karim Benali', jours: 26, statut: 'accepte', demande: { prestation: 'salle_deau', surface: 5, doucheItalienne: true, meubleVasque: true, ...ancien } },
  { nom: 'Lucie Fontaine', jours: 19, statut: 'refuse', motif: 'Travaux reportés à l’an prochain.', demande: { prestation: 'sol', surface: 48, revetement: 'carrelage', depose: true, plinthes: 30, ...ancien } },
  { nom: 'Studio Lauriers', jours: 12, statut: 'accepte', demande: { prestation: 'peinture', surface: 120, etatMurs: 'bon', surfacePlafond: 80, logementPlusDeDeuxAns: false } },
  { nom: 'Paul Verdier', jours: 6, statut: 'vu', demande: { prestation: 'sol', surface: 32, revetement: 'parquet', depose: false, plinthes: 22, ...ancien } },
  { nom: 'Inès Carpentier', jours: 3, statut: 'envoye', demande: { prestation: 'peinture', surface: 38, etatMurs: 'abime', surfacePlafond: 0, ...ancien } },
  { nom: 'Omar Diallo', jours: 1, statut: 'nouveau', demande: { prestation: 'salle_deau', surface: 4, doucheItalienne: true, meubleVasque: false, ...ancien } },
  { nom: 'Claire Rousseau', jours: 0.1, statut: 'nouveau', demande: { prestation: 'peinture', surface: 22, etatMurs: 'moyen', surfacePlafond: 12, ...ancien } },
];

const email = (nom: string) => `${nom.normalize('NFD').replace(/[^a-zA-Z ]/g, '').toLowerCase().replaceAll(' ', '.')}@example.com`;

export async function ajouterExemples(db: PoolClient, espace: string, maintenant: Date): Promise<void> {
  for (const ex of EXEMPLES) {
    const jour = (n: number) => new Date(maintenant.getTime() - ex.jours * 86_400_000 + n * 86_400_000);
    const { id } = await insererDemande(db, espace, { demande: ex.demande, client: { nom: ex.nom, email: email(ex.nom) } }, jour(0));
    if (ex.statut === 'nouveau') continue;
    const envoi = jour(0.5);
    await noter(db, id, 'envoi', envoi, 'Version 1');
    if (ex.statut !== 'envoye') await noter(db, id, 'ouverture', jour(1));
    const repondu = ex.statut === 'accepte' || ex.statut === 'refuse' ? jour(2) : null;
    if (repondu) await noter(db, id, ex.statut === 'accepte' ? 'acceptation' : 'refus', repondu, ex.motif ?? ex.nom);
    await db.query(
      'UPDATE devis SET statut = $2, jeton = $3, envoye_le = $4, expire_le = $5, repondu_le = $6, signataire = $7, motif_refus = $8 WHERE id = $1',
      [id, ex.statut, nouveauJeton(), envoi, new Date(envoi.getTime() + 30 * 86_400_000), repondu, ex.statut === 'accepte' ? ex.nom : null, ex.motif ?? null]);
  }
}
