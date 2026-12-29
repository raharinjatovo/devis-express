import { LIBELLES_PRESTATION, totalLigne } from '@devis/shared';
import type { DevisClient, Ligne, Totaux } from '@devis/shared';
import { date, euros, nombre } from '../format';

export function TableTotaux({ totaux, remise, tva }: { totaux: Totaux; remise: number; tva: number }) {
  return (
    <dl className="totaux">
      {remise > 0 && <><dt>Total brut HT</dt><dd>{euros(totaux.brutCentimes)}</dd><dt>Remise {remise} %</dt><dd>{euros(-totaux.remiseCentimes)}</dd></>}
      <dt>Total HT</dt><dd>{euros(totaux.htCentimes)}</dd>
      <dt>TVA {tva} %</dt><dd>{euros(totaux.tvaCentimes)}</dd>
      <dt className="ttc">Total TTC</dt><dd className="ttc">{euros(totaux.ttcCentimes)}</dd>
    </dl>
  );
}

export function LignesLecture({ lignes }: { lignes: readonly Ligne[] }) {
  return (
    <table className="lignes">
      <thead><tr><th scope="col">Prestation</th><th scope="col">Quantité</th><th scope="col">Prix unitaire HT</th><th scope="col">Total HT</th></tr></thead>
      <tbody>
        {lignes.map((l, i) => (
          <tr key={i}>
            <td>{l.libelle}</td><td data-titre="Quantité">{nombre(l.quantite)} {l.unite}</td>
            <td data-titre="Prix unitaire HT">{euros(l.prixUnitaireCentimes)}</td><td data-titre="Total HT">{euros(totalLigne(l))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function DocumentDevis({ devis }: { devis: DevisClient }) {
  return (
    <article className="papier">
      <header>
        <div><p className="enseigne">Atelier Horizon</p><p>Peinture et rénovation, entreprise fictive</p></div>
        <div><h2>Devis {devis.numero}</h2><p>Version {devis.version}</p>{devis.expireLe && <p>Valable jusqu’au {date(devis.expireLe)}</p>}</div>
      </header>
      <p className="destinataire"><strong>{devis.client.nom}</strong><br />{LIBELLES_PRESTATION[devis.prestation]}</p>
      <LignesLecture lignes={devis.lignes} />
      <TableTotaux totaux={devis.totaux} remise={devis.remise} tva={devis.tva} />
    </article>
  );
}
