import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { alsText, berichtErstellen, kennzahlen, type MetaDaten } from '../src/bericht';
import { freieZiffern, pruefeMetriken, pruefeText } from '../src/pruefung';
import { kwBerlin, kwLesen, lokalZuMs, tageDer } from '../src/zeit';
import { kalender, meta } from './hilfen';

const KW48 = { jahr: 2026, woche: 48 };
const bericht = (gewaehlt: string[] = ['zuordnung_pruefen:ghl', 'variante_entwerfen:plg']) => berichtErstellen({
  kunde: { id: 'K-048', name: 'Studio Brückwerk' },
  standorte: [{ id: 'plg', name: 'Plagwitz' }, { id: 'ghl', name: 'Gohlis' }],
  meta: meta(), kalender: kalender(), kw: KW48,
  dateien: { meta: 'daten/meta/brueckwerk.json', kalender: 'daten/kalender/brueckwerk.json' }, gewaehlt,
});

describe('Kalenderwoche in Europe/Berlin', () => {
  it('Sonntag 23:30 gehört zur laufenden Woche, Montag 00:30 zur nächsten', () => {
    expect(kwBerlin(Date.parse('2026-11-29T23:30:00+01:00'))).toEqual({ jahr: 2026, woche: 48 });
    expect(kwBerlin(Date.parse('2026-11-30T00:30:00+01:00'))).toEqual({ jahr: 2026, woche: 49 });
    // In UTC ist Montag 00:30 Berlin noch Sonntag: die Woche muss trotzdem 49 sein.
    expect(kwBerlin(Date.parse('2026-11-29T23:30:00Z'))).toEqual({ jahr: 2026, woche: 49 });
  });

  it('Buchung am Sonntag 23:30 zählt in KW 48, die am Montag 00:30 nicht', () => {
    const k = kennzahlen(meta(), kalender(), 'ghl', KW48);
    const ids = k.ber.roh.map((b) => b.id);
    expect(ids).toContain('b-ghl-48-09');
    expect(ids).not.toContain('b-ghl-49-01');
  });

  it('Woche der Zeitumstellung', () => {
    // 25.10.2026: um 03:00 Sommerzeit wird 02:00 Winterzeit.
    expect(kwBerlin(Date.parse('2026-10-25T00:30:00Z'))).toEqual({ jahr: 2026, woche: 43 }); // 02:30 Sommerzeit, Sonntag
    expect(kwBerlin(Date.parse('2026-10-25T23:30:00Z'))).toEqual({ jahr: 2026, woche: 44 }); // 00:30 Winterzeit, Montag
    expect(new Date(lokalZuMs('2026-10-25T12:00', 'Europe/Berlin')).toISOString()).toBe('2026-10-25T11:00:00.000Z');
    expect(new Date(lokalZuMs('2026-10-24T12:00', 'Europe/Berlin')).toISOString()).toBe('2026-10-24T10:00:00.000Z');
    // 25 Stundenwerte am Umstellungstag landen alle in KW 43.
    const zeilen = Array.from({ length: 25 }, (_, i) => ({
      id: `h${i}`, kampagneId: 'k', standortId: 's', beginn: new Date(Date.parse('2026-10-24T22:00:00Z') + i * 3600000).toISOString().slice(0, 16),
      stunden: 1 as const, ausgabenCent: 100, impressionen: 0, klicks: 0, besuche: 1,
    }));
    const k = kennzahlen({ konto: { id: 'a', zeitzone: 'UTC' }, zeilen }, { buchungen: [] }, 's', { jahr: 2026, woche: 43 });
    expect(k.metaZeilen).toHaveLength(25);
    expect(k.ausgabenCent).toBe(2500);
  });

  it('Werbekonto in einer anderen Zeitzone: Stundenwerte werden nach Berlin umgerechnet', () => {
    const m: MetaDaten = {
      konto: { id: 'act_ny', zeitzone: 'America/New_York' },
      zeilen: [
        { id: 'a', kampagneId: 'k', standortId: 's', beginn: '2026-11-29T17:00', stunden: 1, ausgabenCent: 1000, impressionen: 0, klicks: 0, besuche: 1 },
        { id: 'b', kampagneId: 'k', standortId: 's', beginn: '2026-11-29T19:00', stunden: 1, ausgabenCent: 700, impressionen: 0, klicks: 0, besuche: 1 },
      ],
    };
    expect(kennzahlen(m, { buchungen: [] }, 's', KW48).ausgabenCent).toBe(1000); // 23:00 Berlin
    expect(kennzahlen(m, { buchungen: [] }, 's', { jahr: 2026, woche: 49 }).ausgabenCent).toBe(700); // 01:00 Berlin, Montag
  });

  it('Tageswerte aus einer anderen Zeitzone werden markiert', () => {
    const m: MetaDaten = { konto: { id: 'act_ny', zeitzone: 'America/New_York' }, zeilen: [{ id: 'a', kampagneId: 'k', standortId: 's', beginn: '2026-11-25T00:00', stunden: 24, ausgabenCent: 1, impressionen: 0, klicks: 0, besuche: 0 }] };
    const h = new Set<string>();
    kennzahlen(m, { buchungen: [] }, 's', KW48, h);
    expect([...h][0]).toContain('America/New_York');
  });

  it('kwLesen weist Unsinn ab', () => {
    expect(() => kwLesen('48')).toThrow();
    expect(() => kwLesen('2026-W54')).toThrow();
    expect(tageDer(kwLesen('2026-W48'))[0]).toBe('2026-11-23');
  });
});

describe('Wochenbericht KW 48', () => {
  it('Plagwitz: 12 gebucht, 8 zugeordnet, 4 unbekannt, Dublette und Storno raus', () => {
    const b = bericht();
    const w = (id: string) => b.metriken[id].wert;
    expect([w('plg.gebucht'), w('plg.zugeordnet'), w('plg.unbekannt'), w('plg.doppelt'), w('plg.storniert')]).toEqual([12, 8, 4, 1, 1]);
    expect(w('plg.ausgaben')).toBe(33000);
    expect(w('plg.kosten')).toBe(4125);
    expect(b.metriken['plg.kosten'].anzeige).toBe('41,25 €');
    expect(b.metriken['plg.abgeschlossen'].anzeige).toBe('nicht in den Beispieldaten');
  });

  it('Gohlis: ohne Zuordnung „Attribution prüfen“, keine Kosten pro Termin', () => {
    const b = bericht();
    expect(b.standorte.find((s) => s.id === 'ghl')!.alarm).toBe('Attribution prüfen');
    expect(b.metriken['ghl.kosten'].anzeige).toBe('nicht aussagekräftig');
    const t = alsText(b);
    expect(t).toContain('Attribution prüfen');
    expect(t).not.toMatch(/konvertiert nicht|funktioniert nicht/);
  });

  it('Abweichung pro Standort aus den vier Vorwochen', () => {
    const b = bericht();
    expect(b.metriken['plg.kostenMedian'].wert).toBe(2995);
    expect(b.metriken['plg.kostenDelta'].anzeige).toBe('+38 %');
    expect(b.standorte.map((s) => s.alarm)).toEqual(['Kosten prüfen', 'Attribution prüfen']);
  });

  it('Eval: jede Zahl im Text stammt aus einer Metrik', () => {
    const b = bericht();
    expect(freieZiffern(b)).toEqual([]);
    expect(pruefeMetriken(b)).toEqual([]);
    expect(pruefeText(alsText(b), b)).toEqual([]);
  });

  it('Eval fängt plausible Fehler', () => {
    const b = bericht();
    const t = alsText(b);
    const faelle = [
      t.replace('12 Buchungen im Kalender', '9 Buchungen im Kalender'), // Zahl vom anderen Standort
      t.replace('41,25', '330,00'), // Zahl von anderswo
      t.replace('12 Buchungen im Kalender', '21 Buchungen im Kalender'), // zwei Standorte addiert
      t.replace('+38', '+28'),
      t.replace('Plagwitz: Kosten pro zugeordneter Buchung +', 'Gohlis: Kosten pro zugeordneter Buchung +'), // Name vertauscht
      t.replace('Studio Brückwerk', 'Studio Gohlis'),
      t.replace('Bei 4 Buchungen', 'Bei 4 von 12 Buchungen'), // Zahl hinzugedichtet
    ];
    for (const f of faelle) {
      expect(f).not.toBe(t);
      expect(pruefeText(f, b).length).toBeGreaterThan(0);
    }
  });

  it('die aufgezeichnete Ausgabe des Skills entspricht dem Code und besteht das Eval', () => {
    const aufgezeichnet = JSON.parse(readFileSync('aufzeichnung/lauf-2/bericht-K-048-2026-W48.json', 'utf8'));
    expect(aufgezeichnet).toEqual(JSON.parse(JSON.stringify(bericht(aufgezeichnet.gewaehlt))));
    expect(pruefeText(alsText(aufgezeichnet), aufgezeichnet)).toEqual([]);
  });

  it('unbekannte Empfehlung wird abgewiesen, ohne Wahl steht „Noch keine Empfehlung“', () => {
    expect(() => bericht(['budget_verdoppeln'])).toThrow(/Unbekannte Empfehlung/);
    expect(alsText(bericht([]))).toContain('Noch keine Empfehlung gewählt.');
  });
});

const angezeigt = (b: ReturnType<typeof bericht>): string[] => [...new Set([
  ...b.abschnitte.flatMap((a) => a.saetze.flat()).filter((t): t is { m: string } => typeof t !== 'string').map((t) => t.m),
  ...b.standorte.flatMap((s) => s.zeilen.map((z) => z.m)),
])];
const kennungen = (b: ReturnType<typeof bericht>, id: string) => b.metriken[id].quellen.map((q) => q.kennung);

describe('Herkunft der Kennzahlen', () => {
  it('jede angezeigte Zahl bringt Datenzeilen mit, außer „Abgeschlossen“', () => {
    const b = bericht();
    const leer = angezeigt(b).filter((id) => b.metriken[id].art !== 'text' && !id.endsWith('.abgeschlossen') && b.metriken[id].quellen.length === 0);
    expect(leer).toEqual([]);
  });

  it('Kosten, Anteil und Abweichung nennen alle Zeilen, aus denen sie gerechnet sind', () => {
    const b = bericht();
    const zug = kennungen(b, 'plg.zugeordnet');
    expect(zug).toHaveLength(8);
    expect(kennungen(b, 'plg.kosten')).toEqual([...kennungen(b, 'plg.ausgaben'), ...zug]);
    const anteil = kennungen(b, 'plg.anteil');
    for (const k of [...zug, ...kennungen(b, 'plg.gebucht')]) expect(anteil).toContain(k);
    expect(new Set(anteil).size).toBe(anteil.length);
    expect(kennungen(b, 'plg.kostenDelta')).toEqual([...kennungen(b, 'plg.kosten'), ...kennungen(b, 'plg.kostenMedian')]);
  });

  it('die Stornierung ist in jeder Liste als storniert markiert', () => {
    const b = bericht();
    for (const m of Object.values(b.metriken)) {
      for (const q of m.quellen.filter((x) => x.kennung === 'b-plg-48-14')) expect(q.text, m.id).toContain('storniert');
    }
    expect(kennungen(b, 'plg.storniert')).toEqual(['b-plg-48-14']);
  });
});

describe('Beschriftungen im Bericht', () => {
  it('Kosten pro zugeordneter Buchung, Besuche über Anzeigen, wahrgenommene Termine', () => {
    const b = bericht();
    const t = alsText(b);
    const labels = b.standorte[0].zeilen.map((z) => z.label);
    expect(labels).toContain('Besuche über Anzeigen');
    expect(labels).toContain('Kosten pro zugeordneter Buchung');
    expect(JSON.stringify(b)).not.toMatch(/gebuchte[mn] Termin|Kosten pro Termin|Besucher/);
    expect(t).toContain('9 von 11 Terminen dieser Woche wurden wahrgenommen');
    expect(t).not.toContain('ist die Person erschienen');
    expect(b.metriken['plg.kostenMedian'].label).toBe('Kosten pro zugeordneter Buchung, Median der Vorwochen');
    expect(b.tabellenhinweis).toBe('Buchungen zählen nach Buchungsdatum, wahrgenommene Termine nach Termindatum.');
  });

  it('Einzahl, wo es nur eine Buchung ist', () => {
    const b = bericht();
    expect(b.metriken['ghl.kosten'].rechnung).toContain('÷ 1 zugeordnete Buchung =');
    // Gohlis mit einer einzigen, nicht zugeordneten Buchung in KW 48
    const k = kalender();
    const ghl48 = k.buchungen.filter((x) => x.standortId === 'ghl' && x.id.startsWith('b-ghl-48'));
    const eine = ghl48.find((x) => x.kampagneId === null)!;
    k.buchungen = k.buchungen.filter((x) => !ghl48.includes(x) || x === eine);
    const b2 = berichtErstellen({
      kunde: { id: 'K-048', name: 'Studio Brückwerk' }, standorte: [{ id: 'ghl', name: 'Gohlis' }],
      meta: meta(), kalender: k, kw: KW48, dateien: { meta: 'm', kalender: 'k' },
    });
    const t2 = alsText(b2);
    expect(t2).toContain('nur 0 von 1 Buchung einer Anzeige zugeordnet ist');
    expect(t2).toContain('1 Buchung im Kalender');
  });
});

describe('Woche ohne Meta-Daten (KW 49)', () => {
  const kw49 = () => berichtErstellen({
    kunde: { id: 'K-048', name: 'Studio Brückwerk' },
    standorte: [{ id: 'plg', name: 'Plagwitz' }, { id: 'ghl', name: 'Gohlis' }],
    meta: meta(), kalender: kalender(), kw: { jahr: 2026, woche: 49 },
    dateien: { meta: 'daten/meta/brueckwerk.json', kalender: 'daten/kalender/brueckwerk.json' },
  });

  it('Besuche, Werbeausgaben und Kosten „fehlt“, keine Kostenabweichung', () => {
    const b = kw49();
    for (const s of ['plg', 'ghl']) {
      for (const x of ['besucher', 'ausgaben', 'kosten']) expect(b.metriken[`${s}.${x}`].anzeige, `${s}.${x}`).toBe('fehlt');
      expect(b.metriken[`${s}.kostenDelta`]).toBeUndefined();
    }
    expect(b.standorte.map((s) => s.alarm)).not.toContain('Kosten prüfen');
    const t = alsText(b);
    expect(t).not.toMatch(/0,00/);
    expect(t).not.toMatch(/\b0 Besuche/);
    expect(freieZiffern(b)).toEqual([]);
    expect(pruefeMetriken(b)).toEqual([]);
    expect(pruefeText(t, b)).toEqual([]);
  });

  it('ohne Buchung: „keine Buchungen“ statt „Anteil 0 %“', () => {
    const b = kw49();
    expect(b.metriken['plg.gebucht'].wert).toBe(0);
    expect(b.metriken['plg.anteil'].anzeige).toBe('keine Buchungen');
    const t = alsText(b);
    expect(t).not.toContain('0 von 0');
    expect(t).not.toMatch(/Plagwitz: 0\s%/);
    expect(b.standorte[0].alarm).toBeNull();
    // Gohlis hat eine Buchung ohne Kennung: die Abweichung beim Anteil bleibt.
    expect(b.standorte[1].alarm).toBe('Attribution prüfen');
  });

  it('KW 48 bleibt, wie sie war', () => {
    const b = bericht();
    expect(b.metriken['plg.besucher'].anzeige).toBe('404');
    expect(b.metriken['plg.ausgaben'].anzeige).toBe('330,00\u00a0€');
    expect(b.metriken['ghl.anteil'].anzeige).toBe('11\u00a0%');
  });
});

describe('Eval: Vorzeichen und Einheit', () => {
  it('ein umgedrehtes Vorzeichen oder eine falsche Einheit wird abgelehnt', () => {
    const b = bericht();
    const t = alsText(b);
    expect(t).toContain('+38\u00a0%');
    expect(t).toContain('41,25\u00a0€');
    for (const f of [
      t.replace('+38\u00a0%', '−38\u00a0%'),
      t.replace('+38\u00a0%', '-38\u00a0%'),
      t.replace('+38\u00a0%', '38\u00a0%'),
      t.replace('41,25\u00a0€', '41,25\u00a0%'),
      t.replace('41,25\u00a0€', '41,25'),
      t.replace('12 Buchungen im Kalender', '12 Besuche im Kalender'),
    ]) {
      expect(f).not.toBe(t);
      expect(pruefeText(f, b).length, f.slice(0, 0)).toBeGreaterThan(0);
    }
  });
});
