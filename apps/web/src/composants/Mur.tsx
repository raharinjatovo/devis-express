import type { Prestation } from '@devis/shared';

const GRILLES: Record<Prestation, { colonnes: number; rangs: number }> = {
  peinture: { colonnes: 20, rangs: 15 }, sol: { colonnes: 20, rangs: 10 }, salle_deau: { colonnes: 5, rangs: 3 },
};

/** Un carreau vaut un mètre carré : la surface choisie se peint sous les yeux du visiteur. */
export function Mur({ prestation, surface, abime = false }: { prestation: Prestation; surface: number; abime?: boolean }) {
  const { colonnes, rangs } = GRILLES[prestation];
  const n = Math.min(Math.max(Math.floor(surface), 0), colonnes * rangs);
  const pleins = Math.floor(n / colonnes), reste = n % colonnes;
  return (
    <figure className="mur">
      <svg viewBox={`0 0 ${colonnes} ${rangs}`} preserveAspectRatio="none" role="img" aria-label={`${n} carreaux peints sur ${colonnes * rangs}, un carreau pour un mètre carré`}>
        <rect width={colonnes} height={rangs} className="mur-nu" />
        <rect width={colonnes} height={pleins} className="mur-peint" />
        <rect y={pleins} width={reste} height={1} className="mur-peint" />
        <path className="mur-joints" vectorEffect="non-scaling-stroke" d={[
          ...Array.from({ length: colonnes - 1 }, (_, i) => `M${i + 1} 0V${rangs}`), ...Array.from({ length: rangs - 1 }, (_, i) => `M0 ${i + 1}H${colonnes}`),
        ].join('')} />
        {abime && <path className="mur-fissure" vectorEffect="non-scaling-stroke" d={`M${colonnes * 0.62} 0l.5 1.3-.7 1.1.9 1.6-.3 1.2.8 1.4M${colonnes * 0.62 + 0.7} 4l1.5.6.9-.3`} />}
      </svg>
      <figcaption>1 carreau représente 1 m²</figcaption>
    </figure>
  );
}
