import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { LIBELLES_STATUT } from '@devis/shared';
import type { StatutAffiche } from '@devis/shared';
import { creerEspace, versErreur } from '../api';
import type { ErreurReponse } from '../api';

export function useTitre(titre: string) { useEffect(() => { document.title = `${titre} | Devis Express`; }, [titre]); }

export const Statut = ({ statut }: { statut: StatutAffiche }) => <span className={`statut statut-${statut}`}>{LIBELLES_STATUT[statut]}</span>;

export const Chargement = () => <p className="page attente" role="status">Chargement en cours</p>;

export function Alerte({ children }: { children: ReactNode }) { return <div className="alerte" role="alert">{children}</div>; }

/** Crée un nouvel espace, puis repart du tableau de bord. */
function BoutonRecommencer() {
  const [echec, setEchec] = useState<string | null>(null);
  const [encours, setEncours] = useState(false);
  const recommencer = async () => {
    setEncours(true);
    try { await creerEspace(); window.location.assign('/entreprise'); } catch (e) { setEchec(versErreur(e).message); setEncours(false); }
  };
  return <>
    {echec && <p role="alert">{echec}</p>}
    <button type="button" className="bouton" disabled={encours} onClick={() => { void recommencer(); }}>Recommencer la démonstration</button>
  </>;
}

const A_RECHARGER: readonly string[] = ['VERSION_PERIMEE', 'DEVIS_MODIFIE', 'DEJA_REPONDU', 'STATUT_INVALIDE', 'DEVIS_EXPIRE'];

export function AlerteErreur({ erreur, recharger }: { erreur: ErreurReponse; recharger: () => void }) {
  return (
    <Alerte>
      <p>{erreur.message}</p>
      {erreur.code === 'ESPACE_EXPIRE' && <BoutonRecommencer />}
      {A_RECHARGER.includes(erreur.code) && <button type="button" className="lien" onClick={recharger}>Recharger le devis</button>}
    </Alerte>
  );
}

export function Probleme({ erreur, reessayer }: { erreur: ErreurReponse; reessayer: () => void }) {
  const expire = erreur.code === 'ESPACE_EXPIRE', perdu = erreur.code === 'INTROUVABLE';
  return (
    <section className="page probleme">
      <h1>{expire ? 'Votre démonstration est terminée' : perdu ? 'Devis introuvable' : 'La page n’a pas pu se charger'}</h1>
      <p>{expire ? 'Vos données ont été effacées après 24 heures. Vous pouvez repartir avec de nouveaux exemples.' : erreur.message}</p>
      {expire ? <BoutonRecommencer />
        : perdu ? <Link className="bouton" to="/">Revenir à l’accueil</Link>
          : <button type="button" className="bouton" onClick={reessayer}>Réessayer</button>}
    </section>
  );
}
