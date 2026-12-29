import { readFileSync } from 'node:fs';
import { create } from 'fontkit';
import PDFDocument from 'pdfkit';
import { LIBELLES_PRESTATION, totalLigne } from '@devis/shared';
import type { DevisClient } from '@devis/shared';

const ENCRE = '#1B2333', BLEU = '#2447A8', GRIS = '#5B6475', FILET = '#CDD3DC';
const GAUCHE = 48, DROITE = 547, BAS = 770;
const police = (nom: string) => readFileSync(new URL(`../polices/${nom}.ttf`, import.meta.url));
const NORMAL = police('NotoSans-Regular'), GRAS = police('NotoSans-Bold');
const analysee = create(NORMAL);
const CONNUS = new Set('characterSet' in analysee ? analysee.characterSet : []);

/** Remplace par « ? » les caractères absents de la police (émojis, idéogrammes). */
export const texteImprimable = (texte: string) =>
  Array.from(texte.normalize('NFC'), (c) => (CONNUS.has(c.codePointAt(0) ?? 0) ? c : '?')).join('');
// L'espace fine d'Intl est remplacée par une espace ordinaire.
const propre = (texte: string) => texte.replace(/[\u202F\u00A0]/g, ' ');
const formatEuros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const formatNombre = new Intl.NumberFormat('fr-FR');
const formatDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'Europe/Paris' });
const euros = (centimes: number) => propre(formatEuros.format(centimes / 100));
const nombre = (n: number) => propre(formatNombre.format(n));
const date = (iso: string) => formatDate.format(new Date(iso));
const COLONNES = { libelle: 250, quantite: 70, prix: 85, total: 94 };

export function genererPdf(devis: DevisClient): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 48, bottom: 40, left: GAUCHE, right: 48 }, bufferPages: true, info: { Title: `Devis ${devis.numero}`, Author: 'Atelier Horizon (démonstration)' } });
    const morceaux: Buffer[] = [];
    doc.on('data', (m: Buffer) => morceaux.push(m)).on('end', () => { resolve(Buffer.concat(morceaux)); }).on('error', reject);

    doc.registerFont('Normal', NORMAL).registerFont('Gras', GRAS);

    const filet = (y: number, couleur = FILET) => doc.moveTo(GAUCHE, y).lineTo(DROITE, y).lineWidth(0.7).strokeColor(couleur).stroke();
    const cellules = (y: number, textes: [string, string, string, string]) => {
      let x = GAUCHE;
      doc.text(textes[0], x, y, { width: COLONNES.libelle });
      x += COLONNES.libelle;
      for (const [i, largeur] of [COLONNES.quantite, COLONNES.prix, COLONNES.total].entries()) {
        doc.text(textes[i + 1] ?? '', x, y, { width: largeur, align: 'right', lineBreak: false });
        x += largeur;
      }
    };
    const entete = (y: number) => {
      doc.font('Gras').fontSize(8.5).fillColor(GRIS);
      cellules(y, ['Prestation', 'Quantité', 'Prix unitaire HT', 'Total HT']);
      filet(y + 15, ENCRE);
      return y + 23;
    };

    doc.font('Gras').fontSize(18).fillColor(BLEU).text('Atelier Horizon', GAUCHE, 48);
    doc.font('Normal').fontSize(9).fillColor(GRIS).text('Peinture et rénovation, entreprise fictive', GAUCHE, 71);
    doc.font('Gras').fontSize(14).fillColor(ENCRE).text(`Devis ${devis.numero}`, 300, 50, { width: 247, align: 'right' });
    doc.font('Normal').fontSize(9).fillColor(GRIS).text(
      [`Version ${devis.version}`, `Établi le ${date(devis.envoyeLe ?? devis.creeLe)}`, ...(devis.expireLe ? [`Valable jusqu'au ${date(devis.expireLe)}`] : [])].join('\n'), 300, 70, { width: 247, align: 'right', lineGap: 2 });

    doc.fontSize(9).fillColor(GRIS).text('Client', GAUCHE, 128);
    doc.font('Gras').fontSize(11).fillColor(ENCRE).text(texteImprimable(devis.client.nom), GAUCHE, 141, { width: 300 });
    doc.font('Normal').fontSize(9).text(texteImprimable(devis.client.email), { width: 300 });
    doc.fillColor(GRIS).text(LIBELLES_PRESTATION[devis.prestation], { width: 300 });

    let y = entete(doc.y + 24);
    for (const ligne of devis.lignes) {
      doc.font('Normal').fontSize(9.5);
      const libelle = texteImprimable(ligne.libelle);
      const hauteur = Math.max(doc.heightOfString(libelle, { width: COLONNES.libelle }), 12);
      if (y + hauteur > BAS - 20) { doc.addPage(); y = entete(48); doc.font('Normal').fontSize(9.5); }
      doc.fillColor(ENCRE);
      cellules(y, [libelle, `${nombre(ligne.quantite)} ${ligne.unite}`, euros(ligne.prixUnitaireCentimes), euros(totalLigne(ligne))]);
      y += hauteur + 7;
      filet(y);
      y += 8;
    }

    // Totaux et réponse restent groupés sur une même page.
    if (y + 190 > BAS) { doc.addPage(); y = 48; }
    const { totaux } = devis;
    const lignesTotaux: [string, number][] = [
      ...(devis.remise > 0 ? [['Total brut HT', totaux.brutCentimes], [`Remise ${devis.remise} %`, -totaux.remiseCentimes]] as [string, number][] : []),
      ['Total HT', totaux.htCentimes], [`TVA ${devis.tva} %`, totaux.tvaCentimes],
    ];
    y += 8;
    doc.font('Normal').fontSize(10).fillColor(ENCRE);
    for (const [libelle, montant] of lignesTotaux) {
      doc.text(libelle, 330, y, { width: 110, lineBreak: false }).text(euros(montant), 440, y, { width: 107, align: 'right', lineBreak: false });
      y += 17;
    }
    doc.rect(320, y, 227, 30).fill(BLEU);
    doc.font('Gras').fontSize(12).fillColor('#FFFFFF').text('Total TTC', 330, y + 9, { lineBreak: false }).text(euros(totaux.ttcCentimes), 420, y + 9, { width: 117, align: 'right', lineBreak: false });
    y += 52;
    if (devis.statut === 'accepte' && devis.reponduLe && devis.signataire) {
      doc.fontSize(10).fillColor(ENCRE).text(`Devis accepté en ligne par ${texteImprimable(devis.signataire)}, le ${date(devis.reponduLe)}.`, GAUCHE, y, { width: 499 });
    }

    const { count } = doc.bufferedPageRange();
    for (let page = 0; page < count; page++) {
      doc.switchToPage(page);
      doc.page.margins.bottom = 0;
      doc.font('Normal').fontSize(8).fillColor(GRIS)
        .text('Document de démonstration, sans valeur commerciale ni juridique. Entreprise, client et prix fictifs.', GAUCHE, 800, { width: 420, lineBreak: false })
        .text(`${page + 1} / ${count}`, 480, 800, { width: 67, align: 'right', lineBreak: false });
    }
    doc.end();
  });
}
