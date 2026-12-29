/** Tarifs fictifs, en centimes hors taxes. */
export const TARIFS = {
  minimum: 25_000,
  peinture: { base: 2_200, murs: { bon: 0, moyen: 600, abime: 1_400 }, plafond: 1_800 },
  sol: { revetement: { stratifie: 2_800, parquet: 5_200, carrelage: 6_000 }, depose: 1_200, plinthes: 900 },
  salleDeau: { forfait: 320_000, surface: 42_000, doucheItalienne: 140_000, meubleVasque: 65_000 },
} as const;

export const BORNES = {
  peinture: { min: 5, max: 300 },
  sol: { min: 5, max: 200 },
  salle_deau: { min: 2, max: 15 },
  annexe: { min: 0, max: 300 },
} as const;
