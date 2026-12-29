const formatEuros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const formatDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' });
const formatCourt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
const formatNombre = new Intl.NumberFormat('fr-FR');

export const euros = (centimes: number) => formatEuros.format(centimes / 100);
export const date = (iso: string) => formatDate.format(new Date(iso));
export const dateCourte = (iso: string) => formatCourt.format(new Date(iso));
export const nombre = (n: number) => formatNombre.format(n);

/** Lit un nombre positif saisi à la française, avec deux décimales au plus. */
export function lireNombre(texte: string): number | null {
  const net = texte.replace(/\s/g, '').replace(',', '.');
  return /^\d{1,9}(\.\d{1,2})?$/.test(net) ? Number(net) : null;
}
export const ecrireNombre = (n: number) => String(n).replace('.', ',');
