import { useState } from 'react';
import { Link } from 'react-router';
import { LIBELLES_PRESTATION, LIBELLES_STATUT, statutAfficheSchema } from '@devis/shared';
import type { StatutAffiche } from '@devis/shared';
import { api, useRessource } from '../api';
import { Chargement, Probleme, Statut, useTitre } from '../composants/Commun';
import { dateCourte, euros } from '../format';

export function Tableau() {
  useTitre('Tableau de bord');
  const { ressource, recharger } = useRessource(api.tableau);
  const [filtre, setFiltre] = useState<StatutAffiche | null>(null);
  if (ressource.etat === 'chargement') return <Chargement />;
  if (ressource.etat === 'erreur') return <Probleme erreur={ressource.erreur} reessayer={recharger} />;
  const { devis, indicateurs } = ressource.valeur;
  const nouveaux = devis.filter((d) => d.statut === 'nouveau').length;
  const visibles = filtre ? devis.filter((d) => d.statut === filtre) : devis;
  return (
    <section className="page">
      <div className="titre-page"><div><h1>Atelier Horizon</h1><p>{nouveaux === 0 ? 'Aucune nouvelle demande à traiter.' : nouveaux === 1 ? '1 nouvelle demande à traiter.' : `${nouveaux} nouvelles demandes à traiter.`}</p></div></div>
      <dl className="indicateurs">
        <div><dt>Montant accepté TTC</dt><dd>{euros(indicateurs.accepteCentimes)}</dd></div>
        <div><dt>Devis en attente</dt><dd>{indicateurs.enAttente}</dd></div>
        <div><dt>Taux d’acceptation</dt><dd>{indicateurs.tauxAcceptation === null ? 'Aucune réponse' : `${indicateurs.tauxAcceptation} %`}</dd></div>
      </dl>
      <div className="filtres" role="group" aria-label="Filtrer par statut">
        <button type="button" aria-pressed={filtre === null} onClick={() => { setFiltre(null); }}>Tous ({devis.length})</button>
        {statutAfficheSchema.options.map((s) => <button key={s} type="button" aria-pressed={filtre === s} onClick={() => { setFiltre(s); }}>{LIBELLES_STATUT[s]} ({devis.filter((d) => d.statut === s).length})</button>)}
      </div>
      {visibles.length === 0 ? <p className="vide">Aucun devis avec ce statut. <button type="button" className="lien" onClick={() => { setFiltre(null); }}>Afficher tous les devis</button></p> : (
        <table className="liste">
          <thead><tr><th scope="col">Client</th><th scope="col">Prestation</th><th scope="col">Reçu le</th><th scope="col">Statut</th><th scope="col">Total TTC</th></tr></thead>
          <tbody>
            {visibles.map((d) => (
              <tr key={d.id}>
                <td><Link to={`/entreprise/devis/${d.id}`}>{d.clientNom}</Link><small>{d.numero}</small></td>
                <td>{LIBELLES_PRESTATION[d.prestation]}</td><td>{dateCourte(d.creeLe)}</td><td><Statut statut={d.statut} /></td><td>{euros(d.ttcCentimes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
