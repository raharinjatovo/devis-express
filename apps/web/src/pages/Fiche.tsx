import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { LIBELLES_PRESTATION, UNITES, modificationSchema, totalLigne, totaliser } from '@devis/shared';
import type { DevisDetail, Evenement, Ligne } from '@devis/shared';
import { api, useRessource, versErreur } from '../api';
import type { ErreurReponse } from '../api';
import { Champ, SaisieNombre } from '../composants/Champs';
import { AlerteErreur, Chargement, Probleme, Statut, useTitre } from '../composants/Commun';
import { DocumentDevis, TableTotaux } from '../composants/Document';
import { date, euros } from '../format';

const EVENEMENTS: Record<Evenement['type'], string> = {
  demande: 'Demande reçue', envoi: 'Devis envoyé', ouverture: 'Ouvert par le client', correction: 'Repris pour correction', acceptation: 'Accepté', refus: 'Refusé',
};

export function Fiche() {
  const { id = '' } = useParams();
  const { ressource, recharger, remplacer } = useRessource(useCallback(() => api.devis(id), [id]));
  useTitre(ressource.etat === 'pret' ? `Devis ${ressource.valeur.numero}` : 'Devis');
  if (ressource.etat === 'chargement') return <Chargement />;
  if (ressource.etat === 'erreur') return <Probleme erreur={ressource.erreur} reessayer={recharger} />;
  const devis = ressource.valeur;
  return (
    <section className="page">
      <p><Link to="/entreprise">Tous les devis</Link></p>
      <div className="titre-page">
        <div><h1>{devis.client.nom}</h1><p>{LIBELLES_PRESTATION[devis.prestation]}, devis {devis.numero}, version {devis.version}</p></div>
        <Statut statut={devis.statut} />
      </div>
      <div className="fiche">
        {devis.statut === 'nouveau' ? <Edition key={devis.version} devis={devis} surMaj={remplacer} recharger={recharger} /> : <Suivi devis={devis} surMaj={remplacer} recharger={recharger} />}
        <aside className="historique">
          <h2>Historique</h2>
          <ol>{devis.evenements.map((e, i) => <li key={i}><strong>{EVENEMENTS[e.type]}</strong><span>{date(e.creeLe)}</span>{e.detail && <span>{e.detail}</span>}</li>)}</ol>
        </aside>
      </div>
    </section>
  );
}

type LigneSaisie = Ligne & { cle: number };
const sansCle = (l: LigneSaisie): Ligne => ({ libelle: l.libelle, quantite: l.quantite, unite: l.unite, prixUnitaireCentimes: l.prixUnitaireCentimes });

interface PropsVolet { devis: DevisDetail; surMaj: (d: DevisDetail) => void; recharger: () => void }

function Edition({ devis, surMaj, recharger }: PropsVolet) {
  const [lignes, setLignes] = useState<LigneSaisie[]>(() => devis.lignes.map((l, cle) => ({ ...l, cle })));
  const [prochaine, setProchaine] = useState(devis.lignes.length);
  const [remise, setRemise] = useState(devis.remise);
  const [validiteJours, setValidite] = useState(devis.validiteJours);
  const [apercu, setApercu] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const [erreurApi, setErreurApi] = useState<ErreurReponse | null>(null);
  const [info, setInfo] = useState('');

  const idErreurs = useId();
  const saisie = { lignes: lignes.map(sansCle), remise, validiteJours, revision: devis.revision };
  const lu = modificationSchema.safeParse(saisie);
  const erreurs = Object.fromEntries(lu.success ? [] : lu.error.issues.map((i) => [i.path.join('.'), i.message])) as Record<string, string>;
  const totaux = lu.success ? totaliser(lu.data.lignes, remise, devis.tva) : null;
  const modifie = !lu.success || JSON.stringify([lu.data.lignes, remise, validiteJours]) !== JSON.stringify([devis.lignes, devis.remise, devis.validiteJours]);
  const changer = (cle: number, p: Partial<Ligne>) => { setInfo(''); setLignes((ls) => ls.map((l) => (l.cle === cle ? { ...l, ...p } : l))); };

  const executer = async (action: () => Promise<DevisDetail>, reussite: string) => {
    setOccupe(true); setErreurApi(null);
    try { surMaj(await action()); setInfo(reussite); } catch (e) { setErreurApi(versErreur(e)); }
    setOccupe(false);
  };
  const enregistrer = () => lu.success ? api.modifier(devis.id, lu.data) : Promise.reject(new Error('Saisie invalide'));

  if (apercu && totaux && lu.success) return (
    <div>
      <p className="note">Aperçu du document que verra le client.</p>
      <DocumentDevis devis={{ ...devis, lignes: lu.data.lignes, remise, totaux }} />
      <p className="actions"><button type="button" className="bouton secondaire" onClick={() => { setApercu(false); }}>Reprendre la modification</button></p>
    </div>
  );
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); void executer(enregistrer, 'Modifications enregistrées.'); }}>
      <ul className="editeur">
        {lignes.map((l, i) => {
          const erreur = ['libelle', 'quantite', 'unite', 'prixUnitaireCentimes'].map((c) => erreurs[`lignes.${i}.${c}`]).find(Boolean);
          const lien = (c: string) => { const faux = Boolean(erreurs[`lignes.${i}.${c}`]); return { 'aria-invalid': faux, 'aria-describedby': faux ? `${idErreurs}-${l.cle}` : undefined }; };
          return (
            <li key={l.cle}>
              <label className="e-libelle">Prestation<textarea rows={2} maxLength={200} value={l.libelle} {...lien('libelle')} onChange={(e) => { changer(l.cle, { libelle: e.target.value }); }} /></label>
              <label>Quantité<SaisieNombre valeur={l.quantite} {...lien('quantite')} surChangement={(quantite) => { changer(l.cle, { quantite }); }} /></label>
              <label>Unité<select value={l.unite} onChange={(e) => { const unite = UNITES.find((u) => u === e.target.value); if (unite) changer(l.cle, { unite }); }}>{UNITES.map((u) => <option key={u}>{u}</option>)}</select></label>
              <label>Prix HT en €<SaisieNombre valeur={l.prixUnitaireCentimes / 100} {...lien('prixUnitaireCentimes')} surChangement={(prix) => { changer(l.cle, { prixUnitaireCentimes: Math.round(prix * 100) }); }} /></label>
              <p className="e-total"><span>Total HT</span>{erreur ? 'À corriger' : euros(totalLigne(l))}</p>
              <button type="button" className="lien" disabled={lignes.length === 1} aria-label={`Supprimer la ligne ${i + 1}`} onClick={() => { setInfo(''); setLignes(lignes.filter((x) => x.cle !== l.cle)); }}>Supprimer</button>
              {erreur && <p id={`${idErreurs}-${l.cle}`} className="note-erreur">{erreur}</p>}
            </li>
          );
        })}
      </ul>
      <button type="button" className="lien" disabled={lignes.length >= 30} onClick={() => { setInfo(''); setLignes([...lignes, { libelle: 'Nouvelle prestation', quantite: 1, unite: 'forfait', prixUnitaireCentimes: 0, cle: prochaine }]); setProchaine(prochaine + 1); }}>Ajouter une ligne</button>
      <div className="editeur-bas">
        <div className="duo">
          <Champ libelle="Remise en %" erreur={erreurs['remise']} aide="De 0 à 30">{(p) => <SaisieNombre {...p} valeur={remise} surChangement={(n) => { setInfo(''); setRemise(n); }} />}</Champ>
          <Champ libelle="Validité en jours" erreur={erreurs['validiteJours']} aide="De 1 à 90">{(p) => <SaisieNombre {...p} valeur={validiteJours} surChangement={(n) => { setInfo(''); setValidite(n); }} />}</Champ>
        </div>
        {totaux ? <TableTotaux totaux={totaux} remise={remise} tva={devis.tva} /> : <p className="note-erreur">Corrigez les valeurs signalées pour voir le total.</p>}
      </div>
      {erreurApi && <AlerteErreur erreur={erreurApi} recharger={recharger} />}
      <p role="status" className="note-info">{info}</p>
      <p className="actions">
        <button type="button" className="bouton" disabled={occupe || !lu.success} onClick={() => { void executer(async () => { let { revision } = devis; if (modifie) { const enregistre = await enregistrer(); surMaj(enregistre); revision = enregistre.revision; } return api.envoyer(devis.id, revision); }, ''); }}>Envoyer au client</button>
        <button type="submit" className="bouton secondaire" disabled={occupe || !lu.success || !modifie}>Enregistrer</button>
        <button type="button" className="bouton secondaire" disabled={!lu.success} onClick={() => { setApercu(true); }}>Aperçu</button>
        {!modifie && <a href={`/api/devis/${devis.id}/pdf`} target="_blank" rel="noreferrer">Ouvrir le PDF</a>}
      </p>
    </form>
  );
}

function Suivi({ devis, surMaj, recharger }: PropsVolet) {
  const [erreurApi, setErreurApi] = useState<ErreurReponse | null>(null);
  const [copie, setCopie] = useState('');
  const [occupe, setOccupe] = useState(false);
  const lien = `${window.location.origin}/d/${devis.jeton ?? ''}`;
  const etape = useRef<HTMLDivElement>(null);
  // Après l'envoi, le bouton utilisé disparaît : le clavier repart de l'étape suivante.
  useEffect(() => { if (document.activeElement === document.body) etape.current?.focus({ preventScroll: true }); }, []);
  const enAttente = devis.statut === 'envoye' || devis.statut === 'vu';
  const corriger = async () => {
    setOccupe(true); setErreurApi(null);
    try { surMaj(await api.corriger(devis.id)); } catch (e) { setErreurApi(versErreur(e)); setOccupe(false); }
  };
  return (
    <div>
      <div className="etape" ref={etape} tabIndex={-1}>
        {enAttente && <>
          <h2>Le devis est prêt pour le client</h2>
          <p>Aucun e-mail ne part de cette démonstration. Ouvrez le lien pour répondre à la place du client.</p>
          <p className="partage"><input readOnly value={lien} aria-label="Lien du client" onFocus={(e) => { e.target.select(); }} />
            <button type="button" className="bouton secondaire" onClick={() => { navigator.clipboard.writeText(lien).then(() => { setCopie('Lien copié.'); }, () => { setCopie('Copie impossible : sélectionnez le lien, puis copiez-le.'); }); }}>Copier le lien</button></p>
          <p role="status" className="note-info">{copie}</p>
        </>}
        {devis.statut === 'accepte' && <><h2>Accepté par {devis.signataire}</h2><p>{devis.reponduLe && `Réponse reçue le ${date(devis.reponduLe)}.`} Les travaux peuvent être planifiés.</p></>}
        {devis.statut === 'refuse' && <><h2>Refusé par le client</h2><p>{devis.motifRefus ?? 'Le client n’a pas indiqué de motif.'}</p></>}
        {devis.statut === 'expire' && <><h2>Le client n’a pas répondu à temps</h2><p>Reprenez le devis pour l’actualiser, puis renvoyez-le avec une nouvelle date.</p></>}
        {erreurApi && <AlerteErreur erreur={erreurApi} recharger={recharger} />}
        <p className="actions">
          {enAttente && <a className="bouton" href={lien}>Ouvrir comme le client</a>}
          {(enAttente || devis.statut === 'expire') && <button type="button" className="bouton secondaire" disabled={occupe} onClick={() => { void corriger(); }}>Corriger le devis</button>}
          <a href={`/api/devis/${devis.id}/pdf`} target="_blank" rel="noreferrer">Ouvrir le PDF</a>
        </p>
      </div>
      <DocumentDevis devis={devis} />
    </div>
  );
}
