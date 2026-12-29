import { describe, expect, it } from 'vitest';
import { demandeSchema, estimer, ligneSchema, modificationSchema, statutEffectif, totaliser, totalLigne } from '../src/index';
import type { Demande } from '../src/index';

const peinture = (p: Partial<Extract<Demande, { prestation: 'peinture' }>> = {}): Demande => ({
  prestation: 'peinture', surface: 40, etatMurs: 'bon', surfacePlafond: 0, logementPlusDeDeuxAns: true, ...p,
});
const montants = (d: Demande) => estimer(d).lignes.map(totalLigne);

describe('estimer', () => {
  it('calcule une peinture de 40 m² sur murs moyens, comme dans la maquette', () => {
    const { lignes, tva } = estimer(peinture({ etatMurs: 'moyen' }));
    expect(lignes.map(totalLigne)).toEqual([88_000, 24_000]);
    expect(totaliser(lignes, 0, tva)).toEqual({
      brutCentimes: 112_000, remiseCentimes: 0, htCentimes: 112_000, tvaCentimes: 11_200, ttcCentimes: 123_200,
    });
  });
  it('compte les murs abîmés et le plafond', () => {
    expect(montants(peinture({ etatMurs: 'abime', surfacePlafond: 10 }))).toEqual([88_000, 56_000, 18_000]);
  });
  it('complète jusqu’au minimum de 250 € HT', () => {
    expect(montants(peinture({ surface: 5 }))).toEqual([11_000, 14_000]);
  });
  it('n’ajoute rien au-dessus du minimum', () => {
    expect(montants(peinture({ surface: 12 }))).toEqual([26_400]);
  });
  it('calcule un sol en parquet avec dépose et plinthes', () => {
    expect(montants({ prestation: 'sol', surface: 20, revetement: 'parquet', depose: true, plinthes: 18, logementPlusDeDeuxAns: true }))
      .toEqual([104_000, 24_000, 16_200]);
  });
  it('distingue les prix des revêtements', () => {
    const prix = (['stratifie', 'parquet', 'carrelage'] as const).map((revetement) =>
      montants({ prestation: 'sol', surface: 10, revetement, depose: false, plinthes: 0, logementPlusDeDeuxAns: true })[0]);
    expect(prix).toEqual([28_000, 52_000, 60_000]);
  });
  it('calcule une salle d’eau avec toutes les options', () => {
    expect(montants({ prestation: 'salle_deau', surface: 4, doucheItalienne: true, meubleVasque: true, logementPlusDeDeuxAns: true }))
      .toEqual([320_000, 168_000, 140_000, 65_000]);
  });
  it('applique 20 % à un logement récent', () => {
    expect(estimer(peinture({ logementPlusDeDeuxAns: false })).tva).toBe(20);
  });
});

describe('totaliser', () => {
  it('applique la remise avant la TVA', () => {
    const { lignes } = estimer(peinture({ etatMurs: 'moyen' }));
    expect(totaliser(lignes, 15, 10)).toEqual({
      brutCentimes: 112_000, remiseCentimes: 16_800, htCentimes: 95_200, tvaCentimes: 9_520, ttcCentimes: 104_720,
    });
  });
  it('arrondit chaque ligne au centime, sans erreur de virgule flottante', () => {
    const ligne = (quantite: number, prixUnitaireCentimes: number) => ({ libelle: 'x', quantite, unite: 'u' as const, prixUnitaireCentimes });
    expect(totalLigne(ligne(1.25, 333))).toBe(416);
    expect(totalLigne(ligne(1.15, 100))).toBe(115);
    expect(totalLigne(ligne(0.5, 1))).toBe(1);
  });
});

describe('validation', () => {
  it.each([4, 301, 12.5])('refuse une surface de peinture de %s', (surface) => {
    expect(demandeSchema.safeParse(peinture({ surface })).success).toBe(false);
  });
  it('ignore un prix ajouté par le navigateur', () => {
    expect(demandeSchema.parse({ ...peinture(), prix: 1 })).not.toHaveProperty('prix');
  });
  const ligne = { libelle: 'Pose', quantite: 1, unite: 'h', prixUnitaireCentimes: 4_500 };
  it('borne les lignes', () => {
    expect(ligneSchema.safeParse(ligne).success).toBe(true);
    for (const faux of [{ quantite: -1 }, { quantite: 1.234 }, { quantite: Number.NaN }, { prixUnitaireCentimes: -5 }, { libelle: '  ' }, { unite: 'kg' }]) {
      expect(ligneSchema.safeParse({ ...ligne, ...faux }).success, JSON.stringify(faux)).toBe(false);
    }
    expect(ligneSchema.safeParse({ ...ligne, quantite: 1.15 }).success).toBe(true);
  });
  it('borne la remise et le nombre de lignes', () => {
    const m = { lignes: [ligne], remise: 30, validiteJours: 30, revision: 0 };
    expect(modificationSchema.safeParse(m).success).toBe(true);
    expect(modificationSchema.safeParse({ ...m, remise: 31 }).success).toBe(false);
    expect(modificationSchema.safeParse({ ...m, lignes: [] }).success).toBe(false);
    expect(modificationSchema.safeParse({ ...m, lignes: Array(31).fill(ligne) }).success).toBe(false);
  });
});

describe('statutEffectif', () => {
  const hier = new Date('2026-01-01'), demain = new Date('2026-01-03'), maintenant = new Date('2026-01-02');
  it('n’expire que les devis sans réponse', () => {
    expect(statutEffectif('envoye', hier, maintenant)).toBe('expire');
    expect(statutEffectif('vu', hier, maintenant)).toBe('expire');
    expect(statutEffectif('vu', demain, maintenant)).toBe('vu');
    expect(statutEffectif('accepte', hier, maintenant)).toBe('accepte');
    expect(statutEffectif('nouveau', null, maintenant)).toBe('nouveau');
  });
});
