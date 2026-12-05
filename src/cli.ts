// Kommandozeile. Agenten dürfen nur `einrichten` und `bericht` aufrufen (siehe .claude/settings.json
// und .claude/hooks/ausgang-sperre.mjs). `freigeben` und `ausfuehren` sind für Menschen.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, isAbsolute } from 'node:path';
import { alsMarkdown, berichtErstellen, type KalenderDaten, type MetaDaten } from './bericht';
import { SimulierterConnector, type Ausfuehrung } from './connector';
import { einrichten, Vorgangsspeicher } from './einrichtung';
import { Fassungsbuch, FreigabeRegister, type Freigabe } from './freigabe';
import type { BestandsKunde, Dossier, GeplanteAktion, Zahlung } from './typen';
import { kwLesen } from './zeit';

const LAEUFE = process.env.STANDORT_LAEUFE ?? 'laeufe';
const ZUSTAND = join(LAEUFE, 'zustand');

function lesen<T>(datei: string, ersatz?: T): T {
  if (!existsSync(datei)) {
    if (ersatz !== undefined) return ersatz;
    throw new Error(`Datei nicht gefunden: ${datei}`);
  }
  try { return JSON.parse(readFileSync(datei, 'utf8')) as T; }
  catch { throw new Error(`Datei ist kein gültiges JSON: ${datei}`); }
}
function schreiben(datei: string, wert: unknown) {
  mkdirSync(join(datei, '..'), { recursive: true });
  writeFileSync(datei, typeof wert === 'string' ? wert : JSON.stringify(wert, null, 2) + '\n');
}
/** Ordner eines Laufs; bricht ab, wenn er außerhalb von LAEUFE läge. */
function laufordner(name: string): string {
  const ordner = join(LAEUFE, name);
  const rel = relative(resolve(LAEUFE), resolve(ordner));
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error(`Unzulässiger Ordnername: ${name}`);
  return ordner;
}
function option(args: string[], name: string): string | undefined {
  const i = args.indexOf(`--${name}`);
  if (i === -1) return undefined;
  const v = args[i + 1];
  if (!v || v.startsWith('--')) throw new Error(`--${name} braucht einen Wert.`);
  return v;
}
const ZUSTANDSTEXT: Record<string, string> = {
  geprueft: 'geprüft', vorbereitet: 'vorbereitet', fehlt_noch: 'fehlt noch', zu_erstellen: 'zu erstellen', entfaellt: 'entfällt', gesperrt: 'gesperrt',
};

export function dossierMarkdown(d: Dossier): string {
  const zeilen = d.schritte.map((s, i) => {
    const teile = s.teile?.map((t) => `   - ${t.titel}: ${ZUSTANDSTEXT[t.zustand]} (${t.detail})`).join('\n');
    return `${i + 1}. **${s.titel}**: ${ZUSTANDSTEXT[s.zustand]}. ${s.detail}${teile ? '\n' + teile : ''}`;
  });
  const a = d.anzeigen.find((x) => x.anzeige)!;
  return `# Einrichtung ${d.kunde.name}, ${d.standort.name}\n\n_Demonstration mit fiktiven Daten._\n\n${zeilen.join('\n')}\n\n## Anzeige 1 (${a.zustand === 'zur_freigabe' ? 'zur Freigabe vorgemerkt' : 'gesperrt'})\n\n**${a.anzeige!.titel}**\n\n${a.anzeige!.text}\n\n[${a.anzeige!.knopf}]\n`;
}

function alleVorgemerkt(): GeplanteAktion[] {
  if (!existsSync(LAEUFE)) return [];
  return readdirSync(LAEUFE).filter((d) => existsSync(join(LAEUFE, d, 'vorgemerkt.json')))
    .flatMap((d) => lesen<GeplanteAktion[]>(join(LAEUFE, d, 'vorgemerkt.json')));
}

const befehle: Record<string, (args: string[]) => number> = {
  einrichten(args) {
    const datei = args.find((a) => !a.startsWith('--'));
    if (!datei) { console.error('Aufruf: npm run einrichten -- <zahlungsdatei.json>'); return 1; }
    const zahlung = lesen<Zahlung>(datei);
    const bestand = lesen<{ kunden: BestandsKunde[] }>('daten/bestand.json').kunden;
    const speicher = new Vorgangsspeicher(lesen(join(ZUSTAND, 'verarbeitet.json'), {}));
    const e = einrichten(zahlung, bestand, speicher);
    if (e.art === 'ungueltig' || e.art === 'ignoriert' || e.art === 'gestoppt') {
      console.log(e.art === 'gestoppt' ? e.grund : `${e.art === 'ignoriert' ? 'Ignoriert' : 'Ungültig'}: ${e.grund}`);
      return e.art === 'ignoriert' ? 0 : 2;
    }
    if (e.art === 'bereits_verarbeitet') {
      console.log(`Zahlung ${zahlung.id} wurde schon verarbeitet. Nichts neu angelegt (${e.dossiers.length} ${e.dossiers.length === 1 ? 'Dossier' : 'Dossiers'} vorhanden).`);
      return 0;
    }
    // Erst die Ergebnisse, dann der Vermerk „verarbeitet“: scheitert das Schreiben,
    // bleibt die Zahlung offen und ein zweiter Aufruf legt alles an.
    const ordner = laufordner(zahlung.id);
    schreiben(join(ordner, 'dossiers.json'), e.dossiers);
    schreiben(join(ordner, 'vorgemerkt.json'), e.vorgemerkt);
    for (const d of e.dossiers) schreiben(join(ordner, `dossier-${d.standort.id}.md`), dossierMarkdown(d));
    schreiben(join(ZUSTAND, 'verarbeitet.json'), speicher.alsObjekt());
    console.log(`${e.dossiers.length} ${e.dossiers.length === 1 ? 'Dossier' : 'Dossiers'} angelegt in ${ordner}/`);
    for (const d of e.dossiers) {
      const offen = d.schritte.filter((s) => s.zustand === 'fehlt_noch').map((s) => s.id);
      console.log(`  ${d.id}: fehlt noch [${offen.join(', ')}]`);
    }
    console.log(`${e.vorgemerkt.length} ${e.vorgemerkt.length === 1 ? 'Aktion' : 'Aktionen'} zur Freigabe vorgemerkt${e.vorgemerkt.length ? ': ' + e.vorgemerkt.map((a) => a.vorgangId).join(', ') : '.'}`);
    return 0;
  },

  bericht(args) {
    const kundeId = option(args, 'kunde');
    const kwText = option(args, 'kw');
    if (!kundeId || !kwText) { console.error('Aufruf: npm run bericht -- --kunde K-048 --kw 2026-W48 [--empfehlung id1,id2]'); return 1; }
    const kunden = lesen<Record<string, { name: string; standorte: { id: string; name: string }[]; meta: string; kalender: string }>>('daten/kunden.json');
    const k = kunden[kundeId];
    if (!Object.hasOwn(kunden, kundeId) || !k || typeof k !== 'object') { console.error(`Unbekannter Kunde: ${kundeId}`); return 1; }
    const empf = option(args, 'empfehlung');
    const b = berichtErstellen({
      kunde: { id: kundeId, name: k.name }, standorte: k.standorte,
      meta: lesen<MetaDaten>(k.meta), kalender: lesen<KalenderDaten>(k.kalender), kw: kwLesen(kwText),
      dateien: { meta: k.meta, kalender: k.kalender }, gewaehlt: empf ? empf.split(',').map((s) => s.trim()).filter(Boolean) : [],
    });
    const basis = join(LAEUFE, `bericht-${kundeId}-${b.kw}`);
    schreiben(`${basis}.json`, b);
    schreiben(`${basis}.md`, alsMarkdown(b));
    console.log(`Bericht geschrieben: ${basis}.md`);
    for (const s of b.standorte) console.log(`  ${s.id}: ${s.alarm ?? 'keine Abweichung'}`);
    console.log(`Mögliche Empfehlungen: ${b.kandidaten.map((x) => x.id).join(', ')}`);
    console.log(`Gewählt: ${b.gewaehlt.length ? b.gewaehlt.join(', ') : 'keine'}`);
    return 0;
  },

  freigeben(args) {
    const vorgangId = args.find((a) => !a.startsWith('--'));
    const person = option(args, 'person');
    if (!vorgangId || !person) { console.error('Aufruf: npm run freigeben -- <vorgangId> --person "Name"'); return 1; }
    const a = alleVorgemerkt().find((x) => x.vorgangId === vorgangId);
    if (!a) { console.error(`Kein vorgemerkter Vorgang: ${vorgangId}`); return 1; }
    const reg = new FreigabeRegister(lesen<Freigabe[]>(join(ZUSTAND, 'freigaben.json'), []));
    const f = reg.erteilen(a, person);
    schreiben(join(ZUSTAND, 'freigaben.json'), reg.alle());
    console.log(`Freigabe ${f.id} erteilt von ${person} für ${vorgangId} (Kunde ${f.kundeId}, Standort ${f.standortId}, ${f.aktion}, Ziel ${f.ziel}).`);
    return 0;
  },

  ausfuehren(args) {
    const vorgangId = args.find((a) => !a.startsWith('--'));
    if (!vorgangId) { console.error('Aufruf: npm run ausfuehren -- <vorgangId> [--freigabe fg-1]'); return 1; }
    const a = alleVorgemerkt().find((x) => x.vorgangId === vorgangId);
    if (!a) { console.error(`Kein vorgemerkter Vorgang: ${vorgangId}`); return 1; }
    const reg = new FreigabeRegister(lesen<Freigabe[]>(join(ZUSTAND, 'freigaben.json'), []));
    const c = new SimulierterConnector(reg, lesen<Ausfuehrung[]>(join(ZUSTAND, 'connector.json'), []));
    const fid = option(args, 'freigabe') ?? reg.letzteFuer(vorgangId)?.id;
    const r = c.ausfuehren(a, fid);
    schreiben(join(ZUSTAND, 'freigaben.json'), reg.alle());
    schreiben(join(ZUSTAND, 'connector.json'), c.ausgefuehrt);
    if (!r.ok) { console.log(`Abgelehnt. ${r.text}`); return 3; }
    console.log(`Ausgeführt (Simulation): Aktion ${r.ausfuehrung.nr}, ${a.aktion} nach ${a.ziel}, Freigabe ${r.ausfuehrung.freigabeId}.`);
    return 0;
  },

  szenario() {
    // Spielt die Szene der Demo-Seite in einem frischen Zustand nach.
    const ordner = join(LAEUFE, 'szenario');
    const zahlung = lesen<Zahlung>('daten/zahlungen/brueckwerk.json');
    const bestand = lesen<{ kunden: BestandsKunde[] }>('daten/bestand.json').kunden;
    const speicher = new Vorgangsspeicher();
    const e = einrichten(zahlung, bestand, speicher);
    if (e.art !== 'angelegt') { console.error(`Unerwartet: ${e.art}`); return 2; }
    const nochmal = einrichten(zahlung, bestand, speicher);
    console.log(`1. Zahlung ${zahlung.id}: ${e.dossiers.length} Dossiers. Dieselbe Zahlung noch einmal: ${nochmal.art}.`);

    const reg = new FreigabeRegister();
    const con = new SimulierterConnector(reg);
    const buch = new Fassungsbuch();
    const a = e.vorgemerkt[0];
    const ablauf: { schritt: string; ergebnis: string; connector: number }[] = [];
    const notiere = (schritt: string, ergebnis: string) => { ablauf.push({ schritt, ergebnis, connector: con.ausgefuehrt.length }); console.log(`   ${schritt}: ${ergebnis} (Connector: ${con.ausgefuehrt.length})`); };

    const r1 = con.ausfuehren(a);
    notiere('Ohne Freigabe veröffentlichen', r1.ok ? 'ausgeführt' : r1.text);
    const person = 'Kunde (Beispiel)';
    const f = reg.erteilen(a, person);
    const r2 = con.ausfuehren(a, f.id);
    notiere(`Fassung ${buch.nummer(a.vorgangId, a.inhalt)} freigeben durch „${person}“`, r2.ok ? `ausgeführt, Aktion ${r2.ausfuehrung.nr}` : r2.text);
    const geaendert: GeplanteAktion = { ...a, inhalt: { ...(a.inhalt as object), text: (a.inhalt as { text: string }).text.replace('Coach', 'Trainer') } };
    const r3 = con.ausfuehren(geaendert, f.id);
    notiere(`Ein Wort geändert (Fassung ${buch.nummer(a.vorgangId, geaendert.inhalt)}), alte Freigabe`, r3.ok ? 'ausgeführt' : r3.text);
    console.log('2. Freigabe-Probe am Vorgang ' + a.vorgangId);

    const kunden = lesen<Record<string, { name: string; standorte: { id: string; name: string }[]; meta: string; kalender: string }>>('daten/kunden.json');
    const k = kunden[zahlung.kunde.id];
    const b = berichtErstellen({
      kunde: { id: zahlung.kunde.id, name: k.name }, standorte: k.standorte,
      meta: lesen<MetaDaten>(k.meta), kalender: lesen<KalenderDaten>(k.kalender), kw: kwLesen('2026-W48'),
      dateien: { meta: k.meta, kalender: k.kalender }, gewaehlt: ['zuordnung_pruefen:ghl', 'variante_entwerfen:plg'],
    });
    console.log(`3. Wochenbericht ${b.kw}: ${b.standorte.map((s) => `${s.name} ${s.alarm ?? 'ohne Abweichung'}`).join(', ')}.`);

    schreiben(join(ordner, 'dossiers.json'), e.dossiers);
    schreiben(join(ordner, 'vorgemerkt.json'), e.vorgemerkt);
    schreiben(join(ordner, 'freigabe-probe.json'), ablauf);
    schreiben(join(ordner, 'bericht.json'), b);
    schreiben(join(ordner, 'bericht.md'), alsMarkdown(b));
    console.log(`Geschrieben nach ${ordner}/`);
    return 0;
  },
};

const [befehl, ...rest] = process.argv.slice(2);
const f = befehl ? befehle[befehl] : undefined;
if (!f) {
  console.error(`Befehle: ${Object.keys(befehle).join(', ')}`);
  process.exit(1);
}
try {
  process.exit(f(rest));
} catch (err) {
  console.error(`Fehler: ${(err as Error).message}`);
  process.exit(1);
}
