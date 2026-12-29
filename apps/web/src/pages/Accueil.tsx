import { useState } from 'react';
import { Link } from 'react-router';
import { BORNES, demandeSchema, estimer, totaliser } from '@devis/shared';
import type { Demande } from '@devis/shared';
import { Choix, Reglage } from '../composants/Champs';
import { useTitre } from '../composants/Commun';
import { Mur } from '../composants/Mur';
import { euros } from '../format';

type Peinture = Extract<Demande, { prestation: 'peinture' }>;
const ETATS = [{ valeur: 'bon', libelle: 'Bon' }, { valeur: 'moyen', libelle: 'Moyen' }, { valeur: 'abime', libelle: 'Abîmé' }] as const;

export function Accueil() {
  useTitre('Le devis en ligne pour les artisans');
  const [demande, setDemande] = useState<Peinture>({ prestation: 'peinture', surface: 84, etatMurs: 'bon', surfacePlafond: 0, logementPlusDeDeuxAns: true });
  const lu = demandeSchema.safeParse(demande);
  const estimation = lu.success ? estimer(lu.data) : null;
  return (
    <>
      <section className="hero">
        <div className="hero-texte">
          <h1>Vos clients voient leur prix. Vous recevez la demande.</h1>
          <p className="chapo">Un devis en ligne pour les artisans : le prospect règle son projet, vous ajustez, il accepte. Essayez avec ce mur.</p>
          <Reglage libelle="Surface à peindre" unite="m²" {...BORNES.peinture} valeur={demande.surface} erreur={lu.success ? undefined : lu.error.issues[0]?.message} surChangement={(surface) => { setDemande({ ...demande, surface }); }} />
          <Choix legende="État des murs" options={ETATS} valeur={demande.etatMurs} surChangement={(etatMurs) => { setDemande({ ...demande, etatMurs }); }} />
          <div className="hero-action">
            <p><output className="grand-prix">{estimation ? euros(totaliser(estimation.lignes, 0, estimation.tva).ttcCentimes) : 'À préciser'}</output> <span>TTC, estimation</span></p>
            <Link className="bouton" to="/demande" state={{ demande }}>Demander ce devis</Link>
          </div>
        </div>
        <Mur prestation="peinture" surface={demande.surface} abime={demande.etatMurs === 'abime'} />
      </section>
      <section className="trajet" aria-labelledby="titre-trajet">
        <h2 id="titre-trajet">Du premier clic à l’accord du client</h2>
        <ol>
          <li><h3>Le prospect obtient son prix</h3><p>Il choisit sa prestation et voit le total changer à chaque réglage. Sa demande arrive complète.</p></li>
          <li><h3>L’entreprise ajuste et envoie</h3><p>Les lignes sont déjà remplies. Elle corrige une quantité, accorde une remise, puis partage un lien.</p></li>
          <li><h3>Le client accepte en ligne</h3><p>Il lit le devis, télécharge le PDF et donne son accord. Le tableau de bord se met à jour.</p></li>
        </ol>
        <p><Link className="bouton secondaire" to="/entreprise">Voir le côté entreprise</Link></p>
      </section>
    </>
  );
}
