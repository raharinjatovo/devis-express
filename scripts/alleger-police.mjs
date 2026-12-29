// Retire d'une police TTF les tables de mise en forme avancée (ligatures, crénage).
// Le PDF se crée plus vite et son texte se copie correctement.
// Usage : node scripts/alleger-police.mjs police.ttf
import { readFileSync, writeFileSync } from 'node:fs';

const RETIREES = new Set(['GSUB', 'GPOS', 'GDEF', 'DSIG']);
const fichier = process.argv[2];
if (!fichier) throw new Error('Indiquez une police TTF.');
const source = readFileSync(fichier);
const tables = Array.from({ length: source.readUInt16BE(4) }, (_, i) => {
  const e = 12 + i * 16;
  const debut = source.readUInt32BE(e + 8);
  return { entree: source.subarray(e, e + 16), nom: source.toString('latin1', e, e + 4), contenu: source.subarray(debut, debut + source.readUInt32BE(e + 12)) };
}).filter((t) => !RETIREES.has(t.nom));

const puissance = 2 ** Math.floor(Math.log2(tables.length));
const entete = Buffer.alloc(12 + tables.length * 16);
source.copy(entete, 0, 0, 4);
entete.writeUInt16BE(tables.length, 4);
entete.writeUInt16BE(puissance * 16, 6);
entete.writeUInt16BE(Math.log2(puissance), 8);
entete.writeUInt16BE((tables.length - puissance) * 16, 10);
const morceaux = [entete];
let position = entete.length;
tables.forEach((t, i) => {
  t.entree.copy(entete, 12 + i * 16);
  entete.writeUInt32BE(position, 12 + i * 16 + 8);
  const complet = Buffer.concat([t.contenu, Buffer.alloc((4 - (t.contenu.length % 4)) % 4)]);
  morceaux.push(complet);
  position += complet.length;
});
writeFileSync(fichier, Buffer.concat(morceaux));
