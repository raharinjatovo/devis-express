import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { ecrireNombre, lireNombre } from '../format';

export function Champ({ libelle, erreur, aide, children }: { libelle: string; erreur?: string | undefined; aide?: string; children: (p: { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }) => ReactNode }) {
  const id = useId();
  const note = erreur ?? aide;
  return (
    <div className="champ">
      <label htmlFor={id}>{libelle}</label>
      {children({ id, 'aria-invalid': Boolean(erreur), 'aria-describedby': note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} className={erreur ? 'note-erreur' : 'note'}>{note}</p>}
    </div>
  );
}

/** Garde le texte tel que saisi ; transmet NaN tant qu'il n'est pas un nombre lisible. */
export function SaisieNombre({ valeur, surChangement, ...reste }: { valeur: number; surChangement: (n: number) => void; id?: string; className?: string; 'aria-label'?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string | undefined }) {
  const [texte, setTexte] = useState(Number.isNaN(valeur) ? '' : ecrireNombre(valeur));
  const lu = lireNombre(texte) ?? Number.NaN;
  if (!Object.is(lu, valeur) && !Number.isNaN(valeur)) setTexte(ecrireNombre(valeur));
  return <input type="text" inputMode="decimal" autoComplete="off" value={texte} {...reste}
    onChange={(e) => { setTexte(e.target.value); surChangement(lireNombre(e.target.value) ?? Number.NaN); }} />;
}

export function Reglage({ libelle, unite, min, max, valeur, erreur, surChangement }: { libelle: string; unite: string; min: number; max: number; valeur: number; erreur?: string | undefined; surChangement: (n: number) => void }) {
  return (
    <Champ libelle={libelle} erreur={erreur} aide={`De ${min} à ${max} ${unite}`}>
      {(p) => (
        <div className="reglage">
          <input type="range" min={min} max={max} aria-label={`${libelle}, curseur`} value={Number.isNaN(valeur) ? min : valeur} onChange={(e) => { surChangement(e.target.valueAsNumber); }} />
          <span className="avec-unite"><SaisieNombre {...p} valeur={valeur} surChangement={surChangement} /><span aria-hidden="true">{unite}</span></span>
        </div>
      )}
    </Champ>
  );
}

export function Choix<T extends string>({ legende, options, valeur, surChangement }: { legende: string; options: readonly { valeur: T; libelle: string; detail?: string }[]; valeur: T; surChangement: (v: T) => void }) {
  const nom = useId();
  return (
    <fieldset className="choix">
      <legend>{legende}</legend>
      <div>
        {options.map((o) => (
          <label key={o.valeur}>
            <input type="radio" name={nom} checked={o.valeur === valeur} onChange={() => { surChangement(o.valeur); }} />
            <span>{o.libelle}{o.detail && <small>{o.detail}</small>}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Case({ libelle, cochee, surChangement }: { libelle: string; cochee: boolean; surChangement: (v: boolean) => void }) {
  return <label className="case"><input type="checkbox" checked={cochee} onChange={(e) => { surChangement(e.target.checked); }} /><span>{libelle}</span></label>;
}
