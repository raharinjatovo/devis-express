import { useCallback } from 'react';
import { Link, useParams } from 'react-router';
import { LIBELLES_PRESTATION } from '@devis/shared';
import { api, useRessource } from '../api';
import { Chargement, Probleme, useTitre } from '../composants/Commun';
import { euros } from '../format';

export function Envoyee() {
  useTitre('Demande envoyée');
  const { id = '' } = useParams();
  const { ressource, recharger } = useRessource(useCallback(() => api.devis(id), [id]));
  if (ressource.etat === 'chargement') return <Chargement />;
  if (ressource.etat === 'erreur') return <Probleme erreur={ressource.erreur} reessayer={recharger} />;
  const devis = ressource.valeur;
  return (
    <section className="page envoyee">
      <h1>Votre demande est arrivée</h1>
      <p className="chapo">{LIBELLES_PRESTATION[devis.prestation]}, estimée à <strong>{euros(devis.totaux.ttcCentimes)} TTC</strong>. L’entreprise la vérifie avant de vous envoyer le devis {devis.numero}.</p>
      <p>Changez maintenant de rôle : ouvrez la demande comme l’entreprise la reçoit.</p>
      <p className="actions"><Link className="bouton" to={`/entreprise/devis/${devis.id}`}>Voir ce que reçoit l’entreprise</Link><Link className="bouton secondaire" to="/demande">Faire une autre demande</Link></p>
    </section>
  );
}
