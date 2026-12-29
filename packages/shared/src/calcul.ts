import type { Demande, Ligne, Totaux } from './schemas';
import { TARIFS } from './tarifs';

const pourcentage = (centimes: number, taux: number) => Math.round((centimes * taux) / 100);

/** Quantité ramenée en centièmes entiers, pour éviter les erreurs de virgule flottante. */
export function totalLigne(ligne: Pick<Ligne, 'quantite' | 'prixUnitaireCentimes'>): number {
  return Math.round((Math.round(ligne.quantite * 100) * ligne.prixUnitaireCentimes) / 100);
}

export function totaliser(lignes: readonly Ligne[], remise: number, tva: number): Totaux {
  const brutCentimes = lignes.reduce((somme, ligne) => somme + totalLigne(ligne), 0);
  const remiseCentimes = pourcentage(brutCentimes, remise);
  const htCentimes = brutCentimes - remiseCentimes;
  const tvaCentimes = pourcentage(htCentimes, tva);
  return { brutCentimes, remiseCentimes, htCentimes, tvaCentimes, ttcCentimes: htCentimes + tvaCentimes };
}

const REVETEMENTS = { stratifie: 'Pose de stratifié', parquet: 'Pose de parquet', carrelage: 'Pose de carrelage' } as const;

function lignesTarif(demande: Demande): Ligne[] {
  const { surface } = demande;
  const m2 = (libelle: string, quantite: number, prixUnitaireCentimes: number): Ligne => ({ libelle, quantite, unite: 'm²', prixUnitaireCentimes });
  const forfait = (libelle: string, prixUnitaireCentimes: number): Ligne => ({ libelle, quantite: 1, unite: 'forfait', prixUnitaireCentimes });

  switch (demande.prestation) {
    case 'peinture': {
      const lignes = [m2('Peinture des murs, deux couches', surface, TARIFS.peinture.base)];
      const murs = TARIFS.peinture.murs[demande.etatMurs];
      if (murs > 0) lignes.push(m2(demande.etatMurs === 'abime' ? 'Réparation et préparation des murs abîmés' : 'Préparation des murs', surface, murs));
      if (demande.surfacePlafond > 0) lignes.push(m2('Peinture du plafond', demande.surfacePlafond, TARIFS.peinture.plafond));
      return lignes;
    }
    case 'sol': {
      const lignes = [m2(REVETEMENTS[demande.revetement], surface, TARIFS.sol.revetement[demande.revetement])];
      if (demande.depose) lignes.push(m2('Dépose de l’ancien sol', surface, TARIFS.sol.depose));
      if (demande.plinthes > 0) lignes.push({ libelle: 'Pose de plinthes', quantite: demande.plinthes, unite: 'ml', prixUnitaireCentimes: TARIFS.sol.plinthes });
      return lignes;
    }
    case 'salle_deau': {
      const lignes = [forfait('Rénovation de salle d’eau, base', TARIFS.salleDeau.forfait), m2('Rénovation selon la surface', surface, TARIFS.salleDeau.surface)];
      if (demande.doucheItalienne) lignes.push(forfait('Douche à l’italienne', TARIFS.salleDeau.doucheItalienne));
      if (demande.meubleVasque) lignes.push(forfait('Meuble vasque', TARIFS.salleDeau.meubleVasque));
      return lignes;
    }
  }
}

export function estimer(demande: Demande): { lignes: Ligne[]; tva: 10 | 20 } {
  const lignes = lignesTarif(demande);
  const manque = TARIFS.minimum - lignes.reduce((somme, ligne) => somme + totalLigne(ligne), 0);
  if (manque > 0) lignes.push({ libelle: 'Complément forfait minimum', quantite: 1, unite: 'forfait', prixUnitaireCentimes: manque });
  return { lignes, tva: demande.logementPlusDeDeuxAns ? 10 : 20 };
}
