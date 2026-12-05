// Wochenbericht aus Beispieldaten von Meta und Kalender. Jede Zahl im Text ist eine Metrik,
// die hier berechnet wird und ihre Quellzeilen mitbringt. Kein Modell schreibt Zahlen.
import { anzahl, datumKurz, delta, euro, prozent, tagKurz } from './format';
import { BERLIN, isoWoche, kwBerlin, kwSchluessel, lokalesDatum, lokalZuMs, tageDer, vorwoche, type Kw } from './zeit';

export interface MetaZeile {
  id: string;
  kampagneId: string;
  standortId: string;
  /** Beginn in der Zeitzone des Werbekontos, ohne Versatz, z. B. 2026-11-23T00:00 */
  beginn: string;
  stunden: 1 | 24;
  ausgabenCent: number;
  impressionen: number;
  klicks: number;
  /** Besuche der Buchungsseite aus Anzeigen */
  besuche: number;
}
export interface MetaDaten { konto: { id: string; zeitzone: string }; zeilen: MetaZeile[] }

export interface Buchung {
  id: string;
  standortId: string;
  angebot: string;
  erstellt: string;
  termin: string;
  status: 'bestaetigt' | 'storniert';
  kontakt: string;
  kampagneId: string | null;
  erschienen: boolean | null;
}
export interface KalenderDaten { buchungen: Buchung[] }

export type Teil = string | { m: string };
export interface Quelle { datei: string; kennung: string; text: string }
export interface Metrik {
  id: string;
  label: string;
  art: 'anzahl' | 'euro' | 'prozent' | 'delta' | 'text' | 'fehlt';
  wert: number | null;
  anzeige: string;
  rechnung: string;
  quellen: Quelle[];
}
export interface Abschnitt { id: string; titel: string; saetze: Teil[][] }
export interface Empfehlung { id: string; teile: Teil[] }
export interface Bericht {
  kunde: { id: string; name: string };
  kw: string;
  standorte: { id: string; name: string; zeilen: { label: string; m: string }[]; alarm: string | null }[];
  abschnitte: Abschnitt[];
  metriken: Record<string, Metrik>;
  kandidaten: Empfehlung[];
  gewaehlt: string[];
  hinweise: string[];
  tabellenhinweis: string;
}

export const TABELLENHINWEIS = 'Buchungen zählen nach Buchungsdatum, wahrgenommene Termine nach Termindatum.';

export const SCHWELLE = 0.25;
export const VORWOCHEN = 4;

const gleicheKw = (a: Kw, b: Kw) => a.jahr === b.jahr && a.woche === b.woche;

function median(werte: number[]): number {
  const s = [...werte].sort((a, b) => a - b);
  const mitte = Math.floor(s.length / 2);
  return s.length % 2 ? s[mitte] : (s[mitte - 1] + s[mitte]) / 2;
}

export function kwDerMetaZeile(z: MetaZeile, zeitzone: string, hinweise?: Set<string>): Kw {
  if (z.stunden === 24) {
    if (zeitzone !== BERLIN) hinweise?.add(`Werbekonto in ${zeitzone} liefert Tageswerte. Zuordnung nach Kontotag, an Wochengrenzen ungenau; Stundenwerte anfordern.`);
    return isoWoche(z.beginn.slice(0, 10));
  }
  return kwBerlin(lokalZuMs(z.beginn, zeitzone));
}

interface Bereinigt { gezaehlt: Buchung[]; doppelt: { b: Buchung; von: string }[]; storniert: Buchung[]; roh: Buchung[] }

export function bereinigen(buchungen: Buchung[], standortId: string, kw: Kw): Bereinigt {
  const roh = buchungen
    .filter((b) => b.standortId === standortId && gleicheKw(kwBerlin(Date.parse(b.erstellt)), kw))
    .sort((a, b) => Date.parse(a.erstellt) - Date.parse(b.erstellt) || a.id.localeCompare(b.id));
  const storniert = roh.filter((b) => b.status === 'storniert');
  const gesehen = new Map<string, string>();
  const gezaehlt: Buchung[] = [];
  const doppelt: { b: Buchung; von: string }[] = [];
  for (const b of roh) {
    if (b.status === 'storniert') continue;
    const k = `${b.kontakt}|${b.angebot}`;
    const erste = gesehen.get(k);
    if (erste) doppelt.push({ b, von: erste });
    else { gesehen.set(k, b.id); gezaehlt.push(b); }
  }
  return { gezaehlt, doppelt, storniert, roh };
}

export interface Kennzahlen {
  ausgabenCent: number;
  besucher: number;
  metaZeilen: MetaZeile[];
  ber: Bereinigt;
  zugeordnet: Buchung[];
  unbekannt: Buchung[];
  termine: Buchung[];
  gekommen: Buchung[];
}

export function kennzahlen(meta: MetaDaten, kal: KalenderDaten, standortId: string, kw: Kw, hinweise?: Set<string>): Kennzahlen {
  const metaZeilen = meta.zeilen.filter((z) => z.standortId === standortId && gleicheKw(kwDerMetaZeile(z, meta.konto.zeitzone, hinweise), kw));
  const kampagnen = new Set(meta.zeilen.filter((z) => z.standortId === standortId).map((z) => z.kampagneId));
  const ber = bereinigen(kal.buchungen, standortId, kw);
  const zugeordnet = ber.gezaehlt.filter((b) => b.kampagneId !== null && kampagnen.has(b.kampagneId));
  const unbekannt = ber.gezaehlt.filter((b) => !zugeordnet.includes(b));
  // Termine dieser Woche: aus allen Wochen bereinigt, dann nach Termindatum gefiltert.
  const wochen = new Map<string, Kw>();
  for (const b of kal.buchungen) if (b.standortId === standortId) { const k = kwBerlin(Date.parse(b.erstellt)); wochen.set(kwSchluessel(k), k); }
  const alle = [...wochen.values()].flatMap((k) => bereinigen(kal.buchungen, standortId, k).gezaehlt);
  const termine = alle.filter((b) => gleicheKw(kwBerlin(Date.parse(b.termin)), kw)).sort((a, b) => a.id.localeCompare(b.id));
  const gekommen = termine.filter((b) => b.erschienen === true);
  return {
    ausgabenCent: metaZeilen.reduce((s, z) => s + z.ausgabenCent, 0),
    besucher: metaZeilen.reduce((s, z) => s + z.besuche, 0),
    metaZeilen, ber, zugeordnet, unbekannt, termine, gekommen,
  };
}

const plural = (n: number, eins: string, viele: string) => (n === 1 ? eins : viele);

export interface BerichtEingabe {
  kunde: { id: string; name: string };
  standorte: { id: string; name: string }[];
  meta: MetaDaten;
  kalender: KalenderDaten;
  kw: Kw;
  dateien: { meta: string; kalender: string };
  gewaehlt?: string[];
}

export function berichtErstellen(e: BerichtEingabe): Bericht {
  const metriken: Record<string, Metrik> = {};
  const hinweise = new Set<string>();
  const m = (id: string): Teil => {
    if (!metriken[id]) throw new Error(`Metrik fehlt: ${id}`);
    return { m: id };
  };
  const neu = (x: Omit<Metrik, 'anzeige'> & { anzeige?: string }) => {
    const anzeige = x.anzeige ?? (x.wert === null ? 'nicht in den Beispieldaten'
      : x.art === 'euro' ? euro(x.wert) : x.art === 'prozent' ? prozent(x.wert) : x.art === 'delta' ? delta(x.wert) : anzahl(x.wert));
    metriken[x.id] = { ...x, anzeige };
  };
  const tage = tageDer(e.kw);
  neu({ id: 'kw', label: 'Kalenderwoche', art: 'text', wert: e.kw.woche, anzeige: `KW ${e.kw.woche}`, rechnung: `ISO-Woche ${kwSchluessel(e.kw)}, Montag bis Sonntag in Europe/Berlin`, quellen: [] });
  neu({ id: 'zeitraum', label: 'Zeitraum', art: 'text', wert: null, anzeige: `${datumKurz(tage[0]).slice(0, 6)} bis ${datumKurz(tage[6])}`, rechnung: `Erster und letzter Tag von ${kwSchluessel(e.kw)}`, quellen: [] });
  neu({ id: 'schwelle', label: 'Schwelle für Abweichungen', art: 'prozent', wert: SCHWELLE, rechnung: 'Fest im Code (SCHWELLE)', quellen: [] });

  const bq = (b: Buchung, zusatz = ''): Quelle => ({
    datei: e.dateien.kalender, kennung: b.id,
    text: `${tagKurz(lokalesDatum(Date.parse(b.erstellt), BERLIN))} gebucht, ${b.kampagneId ?? 'ohne Kampagnenkennung'}${zusatz}`,
  });

  const abschnitte: Abschnitt[] = [{
    id: 'ueberblick', titel: 'Überblick',
    saetze: [['Wochenbericht für ', e.kunde.name, ', ', m('kw'), ' (', m('zeitraum'), '), Zeitzone Europe/Berlin. Alle Daten sind fiktiv.']],
  }];
  const abweichungen: Teil[][] = [];
  const kandidaten: Empfehlung[] = [];
  const standorte: Bericht['standorte'] = [];

  for (const s of e.standorte) {
    const k = kennzahlen(e.meta, e.kalender, s.id, e.kw, hinweise);
    const id = (x: string) => `${s.id}.${x}`;
    const metaQ = k.metaZeilen.map((z) => ({ datei: e.dateien.meta, kennung: z.id, text: `${tagKurz(z.beginn.slice(0, 10))} ${z.kampagneId}: ${euro(z.ausgabenCent)}, ${anzahl(z.besuche)} Besuche` }));
    const hatMeta = k.metaZeilen.length > 0;
    const gebucht = k.ber.gezaehlt.length;
    const zug = k.zugeordnet.length;
    const unb = k.unbekannt.length;
    const anteil = gebucht ? zug / gebucht : null;
    const zuverlaessig = hatMeta && anteil !== null && anteil >= 0.5;
    const kosten = hatMeta && zug ? Math.round(k.ausgabenCent / zug) : null;
    const ohneMeta = `Keine Meta-Zeilen für ${s.name} in ${kwSchluessel(e.kw)}`;
    const zugQ = k.zugeordnet.map((b) => bq(b, '; zugeordnet'));
    const buchungen = (n: number) => `${anzahl(n)} ${plural(n, 'Buchung', 'Buchungen')}`;

    if (hatMeta) {
      neu({ id: id('ausgaben'), label: 'Werbeausgaben', art: 'euro', wert: k.ausgabenCent, rechnung: `Summe der ${k.metaZeilen.length} Zeilen = ${euro(k.ausgabenCent)}`, quellen: metaQ });
      neu({ id: id('besucher'), label: 'Besuche über Anzeigen', art: 'anzahl', wert: k.besucher, rechnung: `Summe der Besuche der Buchungsseite = ${anzahl(k.besucher)}`, quellen: metaQ });
    } else {
      neu({ id: id('ausgaben'), label: 'Werbeausgaben', art: 'fehlt', wert: null, anzeige: 'fehlt', rechnung: ohneMeta, quellen: [] });
      neu({ id: id('besucher'), label: 'Besuche über Anzeigen', art: 'fehlt', wert: null, anzeige: 'fehlt', rechnung: ohneMeta, quellen: [] });
    }
    neu({
      id: id('gebucht'), label: 'Gebucht', art: 'anzahl', wert: gebucht,
      rechnung: `${anzahl(k.ber.roh.length)} Einträge im Kalender, minus ${anzahl(k.ber.doppelt.length)} ${plural(k.ber.doppelt.length, 'Doppelbuchung', 'Doppelbuchungen')}, minus ${anzahl(k.ber.storniert.length)} ${plural(k.ber.storniert.length, 'Stornierung', 'Stornierungen')} = ${anzahl(gebucht)}`,
      quellen: [...k.ber.gezaehlt.map((b) => bq(b)), ...k.ber.doppelt.map((d) => bq(d.b, `; nicht gezählt, Duplikat von ${d.von}`)), ...k.ber.storniert.map((b) => bq(b, '; nicht gezählt, storniert'))],
    });
    neu({ id: id('doppelt'), label: 'Doppelte Buchungen', art: 'anzahl', wert: k.ber.doppelt.length, rechnung: 'Gleicher Kontakt, gleiches Angebot, gleiche Woche: nur die erste zählt', quellen: k.ber.doppelt.map((d) => bq(d.b, `; Duplikat von ${d.von}`)) });
    neu({ id: id('storniert'), label: 'Stornierungen', art: 'anzahl', wert: k.ber.storniert.length, rechnung: 'Status „storniert“ im Kalender', quellen: k.ber.storniert.map((b) => bq(b, '; storniert')) });
    neu({ id: id('zugeordnet'), label: 'Einer Anzeige zugeordnet', art: 'anzahl', wert: zug, rechnung: `Buchungen mit Kampagnenkennung dieses Standorts = ${anzahl(zug)}`, quellen: k.zugeordnet.map((b) => bq(b)) });
    neu({ id: id('unbekannt'), label: 'Herkunft unbekannt', art: 'anzahl', wert: unb, rechnung: `${anzahl(gebucht)} gebucht minus ${anzahl(zug)} zugeordnet = ${anzahl(unb)}`, quellen: k.unbekannt.map((b) => bq(b)) });
    neu({
      id: id('kosten'), label: 'Kosten pro zugeordneter Buchung', art: 'euro', wert: zuverlaessig ? kosten : null,
      anzeige: !hatMeta ? 'fehlt' : zuverlaessig && kosten !== null ? undefined : 'nicht aussagekräftig',
      rechnung: !hatMeta ? ohneMeta
        : kosten !== null ? `${euro(k.ausgabenCent)} ÷ ${anzahl(zug)} ${plural(zug, 'zugeordnete Buchung', 'zugeordnete Buchungen')} = ${euro(kosten)}${zuverlaessig ? '' : '; weniger als die Hälfte der Buchungen zugeordnet, daher nicht ausgewiesen'}` : 'Keine zugeordnete Buchung',
      quellen: [...metaQ, ...zugQ],
    });
    neu({ id: id('termine'), label: 'Termine dieser Woche', art: 'anzahl', wert: k.termine.length, rechnung: 'Bestätigte, nicht doppelte Buchungen mit Termin in dieser Woche', quellen: k.termine.map((b) => bq(b, `; Termin ${tagKurz(lokalesDatum(Date.parse(b.termin), BERLIN))}`)) });
    neu({ id: id('gekommen'), label: 'Gekommen', art: 'anzahl', wert: k.gekommen.length, rechnung: `Termine dieser Woche, die wahrgenommen wurden = ${anzahl(k.gekommen.length)}`, quellen: k.gekommen.map((b) => bq(b, '; wahrgenommen')) });
    neu({ id: id('abgeschlossen'), label: 'Abgeschlossen', art: 'fehlt', wert: null, rechnung: 'Die Beispieldaten enthalten keine Vertragsabschlüsse.', quellen: [] });

    // Vorwochen für die Abweichung
    const vor = Array.from({ length: VORWOCHEN }, (_, i) => vorwoche(e.kw, i + 1)).reverse();
    const vk = vor.map((w) => ({ w, k: kennzahlen(e.meta, e.kalender, s.id, w, hinweise) }));
    const anteile = vk.map(({ k: x }) => (x.ber.gezaehlt.length ? x.zugeordnet.length / x.ber.gezaehlt.length : 0));
    const kostenV = vk.map(({ k: x }) => (x.metaZeilen.length && x.zugeordnet.length ? Math.round(x.ausgabenCent / x.zugeordnet.length) : NaN));
    const anteilMedian = median(anteile);
    const kostenMedian = kostenV.every(Number.isFinite) ? Math.round(median(kostenV)) : null;
    const vorQ = (werte: string[]): Quelle[] => vk.map(({ w }, i) => ({ datei: `${e.dateien.meta}, ${e.dateien.kalender}`, kennung: kwSchluessel(w), text: `KW ${w.woche}: ${werte[i]}` }));

    const gebuchtQ = [
      ...k.ber.gezaehlt.map((b) => bq(b, k.zugeordnet.includes(b) ? '; zugeordnet' : '; nicht zugeordnet')),
      ...k.ber.doppelt.map((d) => bq(d.b, `; nicht gezählt, Duplikat von ${d.von}`)),
      ...k.ber.storniert.map((b) => bq(b, '; nicht gezählt, storniert')),
    ];
    neu({
      id: id('anteil'), label: 'Anteil zugeordnet', art: 'prozent', wert: anteil,
      anzeige: anteil === null ? 'keine Buchungen' : undefined,
      rechnung: anteil === null ? 'Keine Buchung in dieser Woche' : `${anzahl(zug)} ÷ ${anzahl(gebucht)} = ${prozent(anteil)}`,
      quellen: gebuchtQ,
    });
    neu({ id: id('anteilMedian'), label: 'Anteil zugeordnet, Median der Vorwochen', art: 'prozent', wert: anteilMedian, rechnung: `Median von ${anteile.map(prozent).join(', ')}`, quellen: vorQ(anteile.map(prozent)) });

    const anteilAlarm = anteil !== null && anteilMedian > 0 && (anteil - anteilMedian) / anteilMedian <= -SCHWELLE;
    let kostenAlarm = false;
    if (kostenMedian !== null) {
      neu({ id: id('kostenMedian'), label: 'Kosten pro zugeordneter Buchung, Median der Vorwochen', art: 'euro', wert: kostenMedian, rechnung: `Median von ${kostenV.map(euro).join(', ')}`, quellen: vorQ(kostenV.map(euro)) });
      if (zuverlaessig && kosten !== null && anteilMedian >= 0.5) {
        const d = (kosten - kostenMedian) / kostenMedian;
        neu({ id: id('kostenDelta'), label: 'Abweichung der Kosten pro zugeordneter Buchung', art: 'delta', wert: d, rechnung: `(${euro(kosten)} − ${euro(kostenMedian)}) ÷ ${euro(kostenMedian)} = ${delta(d)}`, quellen: [...metriken[id('kosten')].quellen, ...metriken[id('kostenMedian')].quellen] });
        kostenAlarm = Math.abs(d) >= SCHWELLE;
      }
    }

    const satz: Teil[][] = [];
    if (!hatMeta) satz.push(['Keine Meta-Daten in dieser Woche: Besuche über Anzeigen, Werbeausgaben und Kosten pro zugeordneter Buchung fehlen.']);
    if (gebucht === 0) satz.push(hatMeta ? [m(id('besucher')), ' Besuche über Anzeigen, keine Buchungen im Kalender.'] : ['Keine Buchungen im Kalender.']);
    else satz.push([
      ...(hatMeta ? [m(id('besucher')), ' Besuche über Anzeigen, '] : []), m(id('gebucht')), ` ${plural(gebucht, 'Buchung', 'Buchungen')} im Kalender, davon `,
      m(id('zugeordnet')), ' einer Anzeige zugeordnet.',
    ]);
    if (unb > 0) satz.push(['Bei ', m(id('unbekannt')), ` ${plural(unb, 'Buchung', 'Buchungen')} ist die Herkunft unbekannt.`]);
    if (k.ber.doppelt.length || k.ber.storniert.length) {
      const t: Teil[] = ['Nicht mitgezählt: '];
      if (k.ber.doppelt.length) t.push(m(id('doppelt')), ` ${plural(k.ber.doppelt.length, 'doppelte Buchung', 'doppelte Buchungen')}`);
      if (k.ber.doppelt.length && k.ber.storniert.length) t.push(' und ');
      if (k.ber.storniert.length) t.push(m(id('storniert')), ` ${plural(k.ber.storniert.length, 'Stornierung', 'Stornierungen')}`);
      t.push('.');
      satz.push(t);
    }
    if (zuverlaessig && kosten !== null) {
      satz.push(['Kosten pro zugeordneter Buchung: ', m(id('kosten')), ', also ', m(id('ausgaben')), ' Werbeausgaben geteilt durch ', m(id('zugeordnet')), ` ${plural(zug, 'zugeordnete Buchung', 'zugeordnete Buchungen')}.`]);
    } else if (hatMeta && gebucht > 0) {
      satz.push(['Kosten pro zugeordneter Buchung: nicht aussagekräftig, solange nur ', m(id('zugeordnet')), ' von ', m(id('gebucht')), ` ${plural(gebucht, 'Buchung', 'Buchungen')} einer Anzeige zugeordnet `, zug === 1 || gebucht === 1 ? 'ist' : 'sind', '. Attribution prüfen.']);
    }
    if (k.termine.length) {
      satz.push(['Gekommen: ', m(id('gekommen')), ' von ', m(id('termine')), ` ${plural(k.termine.length, 'Termin', 'Terminen')} dieser Woche ${k.gekommen.length === 1 ? 'wurde' : 'wurden'} wahrgenommen. Abgeschlossen: nicht in den Beispieldaten.`]);
    } else {
      satz.push(['Gekommen: keine Termine in dieser Woche. Abgeschlossen: nicht in den Beispieldaten.']);
    }
    abschnitte.push({ id: `standort.${s.id}`, titel: s.name, saetze: satz });

    let alarm: string | null = null;
    if (anteilAlarm) {
      alarm = 'Attribution prüfen';
      abweichungen.push([`${s.name}: `, m(id('anteil')), ' der Buchungen sind einer Anzeige zugeordnet, im Median der vier Vorwochen waren es ', m(id('anteilMedian')), '. Attribution prüfen.']);
      kandidaten.push({ id: `zuordnung_pruefen:${s.id}`, teile: [`${s.name}: Bei `, m(id('unbekannt')), ' von ', m(id('gebucht')), ` ${plural(gebucht, 'Buchung', 'Buchungen')} fehlt die Kampagnenkennung. Buchungsstrecke und Kennung prüfen, Budget bis dahin nicht ändern.`] });
    }
    if (kostenAlarm) {
      alarm = alarm ?? 'Kosten prüfen';
      abweichungen.push([`${s.name}: Kosten pro zugeordneter Buchung `, m(id('kostenDelta')), ' gegenüber dem Median der vier Vorwochen (', m(id('kostenMedian')), ').']);
      kandidaten.push({ id: `variante_entwerfen:${s.id}`, teile: [`${s.name}: eine zweite Anzeigenvariante entwerfen und zur Freigabe vorlegen.`] });
    }
    if (!anteilAlarm && !kostenAlarm) {
      abweichungen.push(hatMeta && gebucht > 0
        ? [`${s.name}: keine Abweichung über der Schwelle von `, m('schwelle'), '.']
        : [`${s.name}: keine Abweichung berechnet, ${hatMeta ? 'keine Buchungen' : 'keine Meta-Daten'} in dieser Woche.`]);
    }

    standorte.push({
      id: s.id, name: s.name, alarm,
      zeilen: [
        { label: 'Besuche über Anzeigen', m: id('besucher') },
        { label: 'Gebucht', m: id('gebucht') },
        { label: 'davon einer Anzeige zugeordnet', m: id('zugeordnet') },
        { label: 'Gekommen', m: id('gekommen') },
        { label: 'Abgeschlossen', m: id('abgeschlossen') },
        { label: 'Werbeausgaben', m: id('ausgaben') },
        { label: 'Kosten pro zugeordneter Buchung', m: id('kosten') },
      ],
    });
  }

  kandidaten.push({ id: 'nichts_aendern', teile: ['Budgets und Anzeigen unverändert lassen.'] });
  const gewaehlt = e.gewaehlt ?? [];
  for (const g of gewaehlt) {
    if (!kandidaten.some((k) => k.id === g)) throw new Error(`Unbekannte Empfehlung „${g}“. Möglich: ${kandidaten.map((k) => k.id).join(', ')}`);
  }
  abschnitte.push({ id: 'abweichungen', titel: 'Abweichungen', saetze: abweichungen });
  abschnitte.push({
    id: 'empfehlung', titel: 'Empfehlung zur Prüfung',
    saetze: gewaehlt.length ? gewaehlt.map((g) => kandidaten.find((k) => k.id === g)!.teile) : [['Noch keine Empfehlung gewählt.']],
  });

  return { kunde: e.kunde, kw: kwSchluessel(e.kw), standorte, abschnitte, metriken, kandidaten, gewaehlt, hinweise: [...hinweise], tabellenhinweis: TABELLENHINWEIS };
}

export function teilText(t: Teil, b: Bericht): string {
  return typeof t === 'string' ? t : b.metriken[t.m].anzeige;
}

export function alsText(b: Bericht): string {
  return b.abschnitte.map((a) => `${a.titel}\n${a.saetze.map((s) => s.map((t) => teilText(t, b)).join('')).join(' ')}`).join('\n\n');
}

export function alsMarkdown(b: Bericht): string {
  const kopf = `# Wochenbericht (Entwurf)\n\n_Demonstration mit fiktiven Daten._\n`;
  const tabelle = ['', `| | ${b.standorte.map((s) => s.name).join(' | ')} |`, `|---|${b.standorte.map(() => '---:').join('|')}|`,
    ...b.standorte[0].zeilen.map((z, i) => `| ${z.label} | ${b.standorte.map((s) => b.metriken[s.zeilen[i].m].anzeige).join(' | ')} |`), '', `_${b.tabellenhinweis}_`, ''].join('\n');
  const teile = b.abschnitte.map((a) => `## ${a.titel}\n\n${a.saetze.map((s) => s.map((t) => teilText(t, b)).join('')).join(' ')}`).join('\n\n');
  return `${kopf}${tabelle}\n${teile}\n`;
}
