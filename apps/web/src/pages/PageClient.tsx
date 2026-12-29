import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { acceptationSchema } from '@devis/shared';
import type { DevisClient } from '@devis/shared';
import { api, useRessource, versErreur } from '../api';
import type { ErreurReponse } from '../api';
import { Case, Champ } from '../composants/Champs';
import { Alerte, Chargement, Probleme, useTitre } from '../composants/Commun';
import { DocumentDevis } from '../composants/Document';
import { date, euros } from '../format';

export function PageClient() {
  const { jeton = '' } = useParams();
  const { ressource, recharger, remplacer } = useRessource(useCallback(() => api.vueClient(jeton), [jeton]));
  useTitre('Votre devis');
  const lisible = ressource.etat === 'pret' && !ressource.valeur.enRevision;
  // Un échec ici ne gêne pas le client : seul le suivi de l'entreprise est en retard.
  useEffect(() => { if (lisible) api.ouvrir(jeton).catch(() => undefined); }, [lisible, jeton]);

  if (ressource.etat === 'chargement') return <Chargement />;
  if (ressource.etat === 'erreur') return <Probleme erreur={ressource.erreur} reessayer={recharger} />;
  if (ressource.valeur.enRevision) return (
    <section className="page probleme"><h1>Devis en cours de révision</h1><p>L’entreprise prépare une nouvelle version. Ce même lien l’affichera dès son envoi.</p><button type="button" className="bouton" onClick={recharger}>Vérifier à nouveau</button></section>
  );
  const { devis } = ressource.valeur;
  return (
    <section className="page client">
      <div>
        <h1>Bonjour {devis.client.nom}, voici votre devis</h1>
        <DocumentDevis devis={devis} />
      </div>
      <Reponse key={`${devis.version}-${devis.statut}`} devis={devis} jeton={jeton} recharger={recharger} surMaj={(d) => { remplacer({ enRevision: false, devis: d }); }} />
    </section>
  );
}

function Reponse({ devis, jeton, surMaj, recharger }: { devis: DevisClient; jeton: string; surMaj: (d: DevisClient) => void; recharger: () => void }) {
  const [nom, setNom] = useState(devis.client.nom);
  const [accord, setAccord] = useState(false);
  const [motif, setMotif] = useState('');
  const [refus, setRefus] = useState(false);
  const [champs, setChamps] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<ErreurReponse | null>(null);
  const [occupe, setOccupe] = useState(false);
  const pdf = <a href={`/api/client/${encodeURIComponent(jeton)}/pdf`} target="_blank" rel="noreferrer">Télécharger le PDF</a>;

  const repondre = async (action: () => Promise<DevisClient>) => {
    setOccupe(true); setErreur(null);
    try { surMaj(await action()); } catch (e) { const lue = versErreur(e); setErreur(lue); setChamps(lue.champs); setOccupe(false); }
  };
  const accepter = () => {
    const lu = acceptationSchema.safeParse({ nom, accord, version: devis.version });
    if (!lu.success) { setChamps(Object.fromEntries(lu.error.issues.map((i) => [i.path.join('.'), i.message]))); return; }
    setChamps({});
    void repondre(() => api.accepter(jeton, lu.data));
  };

  if (devis.statut === 'accepte') return (
    <aside className="reponse accord" role="status"><h2>Votre accord est enregistré</h2><p>Accepté par {devis.signataire}{devis.reponduLe && `, le ${date(devis.reponduLe)}`}.</p><p className="actions">{pdf}<Link to="/entreprise">Voir le tableau de l’entreprise</Link></p></aside>
  );
  if (devis.statut === 'refuse') return <aside className="reponse" role="status"><h2>Votre refus est enregistré</h2><p>L’entreprise en est informée.</p><p className="actions"><Link to="/entreprise">Voir le tableau de l’entreprise</Link></p></aside>;
  if (devis.statut === 'expire') return <aside className="reponse"><h2>Ce devis n’est plus valable</h2><p>Demandez à l’entreprise de l’actualiser.</p><p className="actions">{pdf}</p></aside>;

  const alerte = erreur && <Alerte><p>{erreur.message}</p>{(erreur.code === 'VERSION_PERIMEE' || erreur.code === 'DEJA_REPONDU') && <button type="button" className="lien" onClick={recharger}>Recharger le devis</button>}</Alerte>;
  return refus ? (
    <form className="reponse" onSubmit={(e) => { e.preventDefault(); void repondre(() => api.refuser(jeton, { motif, version: devis.version })); }}>
      <h2>Refuser ce devis</h2>
      <Champ libelle="Motif (facultatif)" erreur={champs['motif']}>{(p) => <textarea {...p} rows={4} maxLength={500} value={motif} onChange={(e) => { setMotif(e.target.value); }} />}</Champ>
      {alerte}
      <p className="actions"><button type="submit" className="bouton danger" disabled={occupe}>Confirmer le refus</button><button type="button" className="lien" onClick={() => { setRefus(false); setErreur(null); }}>Revenir au devis</button></p>
    </form>
  ) : (
    <form className="reponse" noValidate onSubmit={(e) => { e.preventDefault(); accepter(); }}>
      <h2>Votre réponse</h2>
      <p>Total à payer : <strong>{euros(devis.totaux.ttcCentimes)} TTC</strong></p>
      <Champ libelle="Votre nom" erreur={champs['nom']}>{(p) => <input {...p} type="text" maxLength={80} value={nom} onChange={(e) => { setNom(e.target.value); }} />}</Champ>
      <Case libelle={`J’accepte le devis ${devis.numero} et son montant`} cochee={accord} surChangement={setAccord} />
      {champs['accord'] && <p className="note-erreur" role="alert">{champs['accord']}</p>}
      {alerte}
      <p className="actions"><button type="submit" className="bouton" disabled={occupe}>Accepter le devis</button>{pdf}</p>
      <button type="button" className="lien" onClick={() => { setRefus(true); }}>Refuser ce devis</button>
    </form>
  );
}
