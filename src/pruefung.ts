// Eval für den Wochenbericht: Jede Zahl (mit Vorzeichen, Einheit und Bezugswort) und jeder Name
// im Text muss an ihrer Stelle mit der berechneten Metrik übereinstimmen. Freie Ziffern im Fließtext sind verboten.
import { anzahl, delta, euro, prozent } from './format';
import { alsText, type Bericht } from './bericht';

/**
 * Jede Zahl mit allem, was ihren Sinn trägt: Vorzeichen, Einheit (€ oder %) und das Wort danach
 * („12 Buchungen“, „+38 %“, „41,25 €“). Das Minuszeichen U+2212 gilt als „-“.
 */
const WERT = /([+\-\u2212]?)(\d+(?:[.,]\d+)*)(?:[ \u00a0]?(€|%))?(?:[ \u00a0]+([A-Za-zÄÖÜäöüß]+))?/g;
export const werteIn = (text: string): string[] =>
  [...text.matchAll(WERT)].map(([, vz, zahl, einheit, wort]) => `${vz.replace('\u2212', '-')}${zahl}${einheit ? ` ${einheit}` : ''}${wort ? ` ${wort}` : ''}`);

function namenIn(text: string, namen: string[]): string[] {
  if (!namen.length) return [];
  const muster = new RegExp(namen.slice().sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  return text.match(muster) ?? [];
}

/** Vergleicht einen fertigen Text mit den Metriken des Berichts, Zahl für Zahl und Name für Name. */
export function pruefeText(text: string, b: Bericht): string[] {
  const fehler: string[] = [];
  const soll = alsText(b);
  const z1 = werteIn(text), z2 = werteIn(soll);
  for (let i = 0; i < Math.max(z1.length, z2.length); i++) {
    if (z1[i] !== z2[i]) { fehler.push(`Zahl Nr. ${i + 1}: im Text „${z1[i] ?? 'fehlt'}“, berechnet „${z2[i] ?? 'keine'}“`); break; }
  }
  const namen = [b.kunde.name, ...b.standorte.map((s) => s.name)];
  const n1 = namenIn(text, namen), n2 = namenIn(soll, namen);
  for (let i = 0; i < Math.max(n1.length, n2.length); i++) {
    if (n1[i] !== n2[i]) { fehler.push(`Name Nr. ${i + 1}: im Text „${n1[i] ?? 'fehlt'}“, erwartet „${n2[i] ?? 'keiner'}“`); break; }
  }
  return fehler;
}

/** Ziffern dürfen nur aus Metriken kommen, nie aus festem Text. */
export function freieZiffern(b: Bericht): string[] {
  const alle = [...b.abschnitte.flatMap((a) => a.saetze.flat()), ...b.kandidaten.flatMap((k) => k.teile)];
  return alle.filter((t): t is string => typeof t === 'string' && /\d/.test(t));
}

/** Die angezeigte Form jeder Metrik passt zu ihrem Wert. */
export function pruefeMetriken(b: Bericht): string[] {
  const fehler: string[] = [];
  for (const x of Object.values(b.metriken)) {
    if (x.wert === null || x.art === 'text' || x.art === 'fehlt') continue;
    const soll = x.art === 'euro' ? euro(x.wert) : x.art === 'prozent' ? prozent(x.wert) : x.art === 'delta' ? delta(x.wert) : anzahl(x.wert);
    if (soll !== x.anzeige) fehler.push(`${x.id}: angezeigt „${x.anzeige}“, Wert ergibt „${soll}“`);
  }
  return fehler;
}
