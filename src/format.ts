// Deutsche Schreibweise: Dezimalkomma, Tausenderpunkt, geschütztes Leerzeichen vor € und %.
const anzahlF = new Intl.NumberFormat('de-DE');
const euroF = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const prozentF = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 0 });
const deltaF = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 0, signDisplay: 'exceptZero' });

export const anzahl = (n: number) => anzahlF.format(n);
export const euro = (cent: number) => euroF.format(cent / 100);
export const prozent = (anteil: number) => prozentF.format(anteil);
export const delta = (anteil: number) => deltaF.format(anteil);

const WT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export function tagKurz(datum: string): string {
  const [y, m, d] = datum.split('-').map(Number);
  const wt = WT[(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7];
  return `${wt} ${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.`;
}
export function datumKurz(datum: string): string {
  const [y, m, d] = datum.split('-').map(Number);
  return `${String(d).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}`;
}
