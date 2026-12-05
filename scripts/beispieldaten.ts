// Erzeugt die fiktiven Meta- und Kalenderdaten für Studio Brückwerk (KW 44 bis 48 2026).
// Deterministisch: gleicher Lauf, gleiche Dateien.
import { writeFileSync } from 'node:fs';
import type { Buchung, MetaZeile } from '../src/bericht';
import { tageDer } from '../src/zeit';

const KAMPAGNE = { plg: 'kmp_plg_probetraining', ghl: 'kmp_ghl_probetraining' } as const;
type S = keyof typeof KAMPAGNE;
const WOCHEN = [44, 45, 46, 47, 48];

const ausgabenWoche: Record<S, number[]> = { plg: [29800, 30500, 30100, 29600, 33000], ghl: [23800, 24200, 24000, 24100, 24500] };
const besucheWoche: Record<S, number[]> = { plg: [380, 392, 385, 371, 404], ghl: [300, 310, 305, 298, 318] };
const KW48_PLG_AUSGABEN = [4710, 4820, 4650, 4790, 4880, 4600, 4550];
const KW48_PLG_BESUCHE = [58, 61, 55, 63, 66, 49, 52];
const GEWICHT = [1.02, 0.98, 1.0, 1.03, 1.05, 0.95, 0.97];

function verteilen(summe: number): number[] {
  const g = GEWICHT.reduce((a, b) => a + b, 0);
  const teile = GEWICHT.map((w) => Math.round((summe * w) / g));
  teile[6] += summe - teile.reduce((a, b) => a + b, 0);
  return teile;
}

const zeilen: MetaZeile[] = [];
for (const s of ['plg', 'ghl'] as S[]) {
  WOCHEN.forEach((woche, wi) => {
    const tage = tageDer({ jahr: 2026, woche });
    const aus = s === 'plg' && woche === 48 ? KW48_PLG_AUSGABEN : verteilen(ausgabenWoche[s][wi]);
    const bes = s === 'plg' && woche === 48 ? KW48_PLG_BESUCHE : verteilen(besucheWoche[s][wi]);
    tage.forEach((t, i) => zeilen.push({
      id: `${s}-${t}`, kampagneId: KAMPAGNE[s], standortId: s, beginn: `${t}T00:00`, stunden: 24,
      ausgabenCent: aus[i], impressionen: bes[i] * 23 + (i * 37) % 90, klicks: Math.round(bes[i] * 1.31), besuche: bes[i],
    }));
  });
}

const buchungen: Buchung[] = [];
const p2 = (n: number) => String(n).padStart(2, '0');
function plus(datum: string, tage: number): string {
  return new Date(Date.parse(`${datum}T12:00:00Z`) + tage * 86400000).toISOString().slice(0, 10);
}
// Winterzeit in Berlin: +01:00 für alle Daten hier (KW 44 beginnt nach der Umstellung).
const zeit = (datum: string, h: number, min = 0) => `${datum}T${p2(h)}:${p2(min)}:00+01:00`;

// Vorwochen: zugeordnet und ohne Kennung, gleichmäßig über die Woche verteilt.
const vorZug: Record<S, number[]> = { plg: [10, 11, 10, 9], ghl: [7, 8, 7, 6] };
const vorUnb: Record<S, number[]> = { plg: [4, 4, 4, 4], ghl: [3, 2, 3, 3] };
for (const s of ['plg', 'ghl'] as S[]) {
  WOCHEN.slice(0, 4).forEach((woche, wi) => {
    const tage = tageDer({ jahr: 2026, woche });
    const n = vorZug[s][wi] + vorUnb[s][wi];
    for (let i = 0; i < n; i++) {
      const tag = tage[i % 7];
      buchungen.push({
        id: `b-${s}-${woche}-${p2(i + 1)}`, standortId: s, angebot: 'Probetraining',
        erstellt: zeit(tag, 8 + ((i * 3) % 12), (i * 17) % 60), termin: zeit(plus(tag, 2), 17 + (i % 3)),
        status: 'bestaetigt', kontakt: `kt-${s}-${woche}-${i + 1}`,
        kampagneId: i < vorZug[s][wi] ? KAMPAGNE[s] : null, erschienen: i % 5 !== 4,
      });
    }
  });
}

// KW 48, Plagwitz: 14 Einträge, davon 1 doppelt und 1 storniert.
const t48 = tageDer({ jahr: 2026, woche: 48 });
const plg48: [number, number, boolean, number, boolean | null][] = [
  // [Tag, Stunde, zugeordnet, Termin in Tagen, erschienen]
  [0, 9, true, 2, true], [0, 19, true, 2, true], [1, 7, true, 1, true], [1, 21, true, 3, false],
  [2, 12, true, 1, true], [3, 18, true, 1, true], [4, 8, true, 3, null], [5, 10, true, 3, null],
  [0, 20, false, 2, true], [2, 16, false, 2, false], [4, 13, false, 4, null], [6, 11, false, 2, null],
];
plg48.forEach(([d, h, zug, termin, er], i) => buchungen.push({
  id: `b-plg-48-${p2(i + 1)}`, standortId: 'plg', angebot: 'Probetraining',
  erstellt: zeit(t48[d], h, (i * 13) % 60), termin: zeit(plus(t48[d], termin), 18),
  status: 'bestaetigt', kontakt: `kt-plg-48-${i + 1}`, kampagneId: zug ? KAMPAGNE.plg : null, erschienen: er,
}));
buchungen.push({
  id: 'b-plg-48-13', standortId: 'plg', angebot: 'Probetraining', erstellt: zeit(t48[1], 7, 49), termin: zeit(t48[2], 18),
  status: 'bestaetigt', kontakt: 'kt-plg-48-3', kampagneId: KAMPAGNE.plg, erschienen: null,
});
buchungen.push({
  id: 'b-plg-48-14', standortId: 'plg', angebot: 'Probetraining', erstellt: zeit(t48[3], 15, 40), termin: zeit(t48[5], 10),
  status: 'storniert', kontakt: 'kt-plg-48-14', kampagneId: KAMPAGNE.plg, erschienen: null,
});

// KW 48, Gohlis: 9 Buchungen, nur 1 mit Kampagnen-Kennung. Eine am Sonntag 23:30,
// eine am Montag 00:30 der Folgewoche (gehört nicht in KW 48).
const ghl48: [number, number, number, boolean, number, boolean | null][] = [
  [0, 10, 5, true, 1, true], [0, 17, 30, false, 2, true], [1, 9, 15, false, 1, true], [2, 13, 0, false, 2, true],
  [2, 20, 45, false, 1, false], [3, 8, 20, false, 1, true], [4, 12, 10, false, 3, null], [5, 15, 0, false, 2, null],
  [6, 23, 30, false, 1, null],
];
ghl48.forEach(([d, h, min, zug, termin, er], i) => buchungen.push({
  id: `b-ghl-48-${p2(i + 1)}`, standortId: 'ghl', angebot: 'Probetraining',
  erstellt: zeit(t48[d], h, min), termin: zeit(plus(t48[d], termin), 18),
  status: 'bestaetigt', kontakt: `kt-ghl-48-${i + 1}`, kampagneId: zug ? KAMPAGNE.ghl : null, erschienen: er,
}));
buchungen.push({
  id: 'b-ghl-49-01', standortId: 'ghl', angebot: 'Probetraining', erstellt: '2026-11-30T00:30:00+01:00', termin: '2026-12-02T18:00:00+01:00',
  status: 'bestaetigt', kontakt: 'kt-ghl-49-1', kampagneId: null, erschienen: null,
});

writeFileSync('daten/meta/brueckwerk.json', JSON.stringify({ hinweis: 'Fiktive Beispieldaten', konto: { id: 'act_beispiel_1001', zeitzone: 'Europe/Berlin' }, zeilen }, null, 2) + '\n');
writeFileSync('daten/kalender/brueckwerk.json', JSON.stringify({ hinweis: 'Fiktive Beispieldaten', buchungen }, null, 2) + '\n');
console.log(`Meta: ${zeilen.length} Zeilen, Kalender: ${buchungen.length} Buchungen`);
