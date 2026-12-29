import { useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { BORNES, LIBELLES_PRESTATION, demandeSchema, estimer, nouvelleDemandeSchema, totalLigne, totaliser } from '@devis/shared';
import type { Client, Demande as TypeDemande, Prestation } from '@devis/shared';
import { api, versErreur } from '../api';
import { Case, Champ, Choix, Reglage } from '../composants/Champs';
import { Alerte, useTitre } from '../composants/Commun';
import { Mur } from '../composants/Mur';
import { euros } from '../format';

const DEPARTS: { [P in Prestation]: Extract<TypeDemande, { prestation: P }> } = {
  peinture: { prestation: 'peinture', surface: 40, etatMurs: 'moyen', surfacePlafond: 0, logementPlusDeDeuxAns: true },
  sol: { prestation: 'sol', surface: 25, revetement: 'parquet', depose: false, plinthes: 0, logementPlusDeDeuxAns: true },
  salle_deau: { prestation: 'salle_deau', surface: 4, doucheItalienne: false, meubleVasque: false, logementPlusDeDeuxAns: true },
};
const PRESTATIONS = [
  { valeur: 'peinture', libelle: 'Peinture', detail: 'Murs et plafonds' }, { valeur: 'sol', libelle: 'Sol', detail: 'Stratifié, parquet, carrelage' },
  { valeur: 'salle_deau', libelle: 'Salle d’eau', detail: 'Rénovation complète' },
] as const;

const lireDepart = (etat: unknown): TypeDemande => {
  const lu = demandeSchema.safeParse(typeof etat === 'object' && etat !== null && 'demande' in etat ? etat.demande : null);
  return lu.success ? lu.data : DEPARTS.peinture;
};

export function Demande() {
  useTitre('Demander un devis');
  const naviguer = useNavigate();
  const { state } = useLocation() as { state: unknown };
  const [demande, setDemande] = useState<TypeDemande>(() => lireDepart(state));
  const [client, setClient] = useState<Client>({ nom: 'Camille Exemple', email: 'camille@example.com' });
  const [champs, setChamps] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const formulaire = useRef<HTMLFormElement>(null);

  const lu = demandeSchema.safeParse(demande);
  const directs = Object.fromEntries(lu.success ? [] : lu.error.issues.map((i) => [i.path.join('.'), i.message])) as Record<string, string>;
  const estimation = lu.success ? estimer(lu.data) : null;
  const totaux = estimation && totaliser(estimation.lignes, 0, estimation.tva);

  const envoyer = async () => {
    const saisie = nouvelleDemandeSchema.safeParse({ demande, client });
    if (!saisie.success) {
      setChamps(Object.fromEntries(saisie.error.issues.map((i) => [i.path.join('.'), i.message])));
      requestAnimationFrame(() => { formulaire.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); });
      return;
    }
    setChamps({}); setMessage(null); setEnvoi(true);
    try {
      const { id } = await api.demander(saisie.data);
      await naviguer(`/demande/envoyee/${id}`);
    } catch (e) {
      const erreur = versErreur(e);
      setChamps(erreur.champs); setMessage(erreur.message); setEnvoi(false);
    }
  };

  return (
    <form ref={formulaire} className="page demande" noValidate onSubmit={(e) => { e.preventDefault(); void envoyer(); }}>
      <div className="demande-saisie">
        <h1>Votre projet, votre prix</h1>
        <Choix legende="Prestation" options={PRESTATIONS} valeur={demande.prestation} surChangement={(p) => { setDemande({ ...DEPARTS[p], logementPlusDeDeuxAns: demande.logementPlusDeDeuxAns }); }} />
        <Mur prestation={demande.prestation} surface={demande.surface} abime={demande.prestation === 'peinture' && demande.etatMurs === 'abime'} />
        <Reglage key={demande.prestation} libelle="Surface" unite="m²" {...BORNES[demande.prestation]} valeur={demande.surface} erreur={directs['surface']} surChangement={(surface) => { setDemande({ ...demande, surface }); }} />
        {demande.prestation === 'peinture' && <>
          <Choix legende="État des murs" valeur={demande.etatMurs} surChangement={(etatMurs) => { setDemande({ ...demande, etatMurs }); }}
            options={[{ valeur: 'bon', libelle: 'Bon' }, { valeur: 'moyen', libelle: 'Moyen', detail: 'Petits trous' }, { valeur: 'abime', libelle: 'Abîmé', detail: 'Fissures' }]} />
          <Reglage libelle="Plafond à peindre" unite="m²" {...BORNES.annexe} valeur={demande.surfacePlafond} erreur={directs['surfacePlafond']} surChangement={(surfacePlafond) => { setDemande({ ...demande, surfacePlafond }); }} />
        </>}
        {demande.prestation === 'sol' && <>
          <Choix legende="Revêtement" valeur={demande.revetement} surChangement={(revetement) => { setDemande({ ...demande, revetement }); }}
            options={[{ valeur: 'stratifie', libelle: 'Stratifié' }, { valeur: 'parquet', libelle: 'Parquet' }, { valeur: 'carrelage', libelle: 'Carrelage' }]} />
          <Reglage libelle="Plinthes à poser" unite="ml" {...BORNES.annexe} valeur={demande.plinthes} erreur={directs['plinthes']} surChangement={(plinthes) => { setDemande({ ...demande, plinthes }); }} />
          <Case libelle="Retirer l’ancien sol" cochee={demande.depose} surChangement={(depose) => { setDemande({ ...demande, depose }); }} />
        </>}
        {demande.prestation === 'salle_deau' && <>
          <Case libelle="Douche à l’italienne" cochee={demande.doucheItalienne} surChangement={(doucheItalienne) => { setDemande({ ...demande, doucheItalienne }); }} />
          <Case libelle="Meuble vasque" cochee={demande.meubleVasque} surChangement={(meubleVasque) => { setDemande({ ...demande, meubleVasque }); }} />
        </>}
        <Case libelle="Le logement a plus de deux ans (TVA à 10 %)" cochee={demande.logementPlusDeDeuxAns} surChangement={(logementPlusDeDeuxAns) => { setDemande({ ...demande, logementPlusDeDeuxAns }); }} />
        <h2>Vos coordonnées</h2>
        <p className="note">Elles sont déjà remplies avec un exemple. Gardez-le : aucun e-mail n’est envoyé.</p>
        <div className="duo">
          <Champ libelle="Nom" erreur={champs['client.nom']}>{(p) => <input {...p} type="text" maxLength={80} value={client.nom} onChange={(e) => { setClient({ ...client, nom: e.target.value }); }} />}</Champ>
          <Champ libelle="Adresse e-mail" erreur={champs['client.email']}>{(p) => <input {...p} type="email" maxLength={120} value={client.email} onChange={(e) => { setClient({ ...client, email: e.target.value }); }} />}</Champ>
        </div>
      </div>
      <aside className="ticket" aria-label="Votre estimation">
        <h2>{LIBELLES_PRESTATION[demande.prestation]}</h2>
        {estimation && totaux ? (
          <>
            <dl className="ticket-lignes">
              {estimation.lignes.map((l) => <div key={l.libelle}><dt>{l.libelle}</dt><dd>{euros(totalLigne(l))}</dd></div>)}
              <div><dt>TVA {estimation.tva} %</dt><dd>{euros(totaux.tvaCentimes)}</dd></div>
            </dl>
            <p className="ticket-total">Total TTC <output className="grand-prix">{euros(totaux.ttcCentimes)}</output></p>
          </>
        ) : <p className="ticket-total">Corrigez les valeurs signalées pour voir le prix.</p>}
        {message && <Alerte>{message}</Alerte>}
        <button type="submit" className="bouton" disabled={envoi || !lu.success}>{envoi ? 'Envoi en cours' : 'Envoyer ma demande'}</button>
      </aside>
    </form>
  );
}
