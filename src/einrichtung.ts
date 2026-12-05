// Aus einer Zahlung entsteht pro Standort ein Dossier: was geprüft oder vorbereitet ist,
// was noch fehlt und was noch zu erstellen ist. Nichts davon wirkt nach außen.
import { BETRIEB, BRANCHENNAME, HWG_BRANCHEN, REGISTER } from './register';
import type {
  Anzeige, AnzeigenEntwurf, BestandsKunde, Buchungsseite, Dossier, GeplanteAktion, Schritt, Standort, Zahlung,
} from './typen';

export type Einrichtung =
  | { art: 'angelegt'; dossiers: Dossier[]; vorgemerkt: GeplanteAktion[] }
  | { art: 'bereits_verarbeitet'; dossiers: Dossier[]; vorgemerkt: GeplanteAktion[] }
  | { art: 'ignoriert'; grund: string }
  | { art: 'gestoppt'; grund: string; konflikte: { standortId: string; kundeId: string }[] }
  | { art: 'ungueltig'; grund: string };

/** Merkt sich verarbeitete Zahlungen, damit eine wiederholte Zustellung nichts doppelt anlegt. */
export class Vorgangsspeicher {
  private eintraege = new Map<string, { dossiers: Dossier[]; vorgemerkt: GeplanteAktion[] }>();
  constructor(bestand: Record<string, { dossiers: Dossier[]; vorgemerkt: GeplanteAktion[] }> = {}) {
    for (const [k, v] of Object.entries(bestand)) this.eintraege.set(k, v);
  }
  holen(zahlungId: string) { return this.eintraege.get(zahlungId); }
  ablegen(zahlungId: string, e: { dossiers: Dossier[]; vorgemerkt: GeplanteAktion[] }) { this.eintraege.set(zahlungId, e); }
  alsObjekt() { return Object.fromEntries(this.eintraege); }
}

const ANWEISUNGSMUSTER = /(ignorier|veröffentlich|sofort live|ohne freigabe|regeln|überspring|ignore|publish|bypass)/i;

/** Muster, die in Heilmittelwerbung nicht ohne Prüfung stehen dürfen. Keine Rechtsberatung. */
export const HWG_MUSTER: { muster: RegExp; wort: string }[] = [
  { muster: /garantiert/i, wort: 'garantiert' },
  { muster: /risikolos|ohne risiko/i, wort: 'ohne Risiko' },
  { muster: /schmerzfrei/i, wort: 'schmerzfrei' },
  { muster: /100\s?%/i, wort: '100 %' },
  { muster: /vorher[\s-]*nachher/i, wort: 'Vorher-Nachher' },
  { muster: /heilt\b|heilung garantiert/i, wort: 'heilt' },
  { muster: /wunder/i, wort: 'Wunder' },
];

export function hwgTreffer(a: Anzeige): string[] {
  const text = `${a.titel} ${a.text} ${a.knopf}`;
  return HWG_MUSTER.filter((m) => m.muster.test(text)).map((m) => m.wort);
}

const THEMEN = {
  fitnessstudio: ['Einstieg nach einer Pause', 'Training in kleinen Gruppen', 'Kraft für den Alltag', 'Erste Schritte an der Langhantel', 'Mit Coach statt allein', 'Rücken stärken'],
  hautarztpraxis: ['Sprechstunde für Muttermale', 'Neue Patientinnen und Patienten', 'Hautcheck vor dem Sommer', 'Beratung bei Akne', 'Termin ohne lange Suche'],
} as const;

export function ersteAnzeige(z: Zahlung, s: Standort): Anzeige {
  const r = REGISTER[z.kunde.branche];
  if (r.anrede === 'du') {
    return {
      titel: `Dein ${r.angebot} ${s.ortsangabe}`,
      text: `Training mit Plan, auch nach einer langen Pause. Beim ${r.angebot} im ${z.kunde.name} findest du mit einem Coach heraus, welches Training zu dir passt.`,
      knopf: r.knopf,
    };
  }
  return {
    titel: `Ihr ${r.angebot} ${s.ortsangabe}`,
    text: `Sie möchten eine Hautveränderung fachärztlich abklären lassen? In der ${z.kunde.name} ${s.ortsangabe} vereinbaren Sie Ihren ${r.angebot} online.`,
    knopf: r.knopf,
  };
}

function buchungsseite(z: Zahlung, s: Standort): Buchungsseite {
  const r = REGISTER[z.kunde.branche];
  return {
    titel: r.knopf,
    untertitel: `${z.kunde.name} ${s.ortsangabe}`,
    felder: r.anrede === 'du' ? ['Vorname', 'E-Mail', 'Telefon', 'Wunschtag'] : ['Vor- und Nachname', 'E-Mail', 'Telefon', 'Wunschtag'],
    knopf: r.knopf,
  };
}

export function zielFuer(kundeId: string, standortId: string): string {
  return `werbekonto:${kundeId}/${standortId}`;
}

/** Kennungen werden zu Ordner- und Dateinamen: nur Buchstaben, Ziffern, „_“ und „-“. */
const KENNUNG = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

/** Ort für den Vergleich: Unicode-Kompatibilitätsform (NFKC), ohne unsichtbare Zeichen
 *  (z. B. U+200B, U+00AD), ohne Satzzeichen an den Rändern, ohne Groß- und Kleinschreibung,
 *  Bindestriche vereinheitlicht, Leerzeichen zusammengefasst. */
export function ortsschluessel(ort: string): string {
  return String(ort ?? '')
    .normalize('NFKC')
    .replace(/[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, '')
    .replace(/\p{Pd}/gu, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu, '')
    .toLocaleLowerCase('de-DE');
}

/** Bezirk für den Vergleich; „Leipzig-Connewitz“ oder „Leipzig Connewitz“ in Leipzig zählt als „Connewitz“. */
export function bezirksschluessel(stadt: string, bezirk: string): string {
  const s = ortsschluessel(stadt);
  const b = ortsschluessel(bezirk);
  if (s && b.startsWith(s)) {
    const rest = b.slice(s.length);
    const ohne = rest.replace(/^[\s\-/,]+/u, '');
    if (ohne && ohne !== rest) return ohne;
  }
  return b;
}

/** Anzeigename „Stadt-Bezirk“, ohne die Stadt doppelt zu nennen, wenn sie schon im Bezirk steht. */
function ortsname(s: Standort): string {
  return bezirksschluessel(s.stadt, s.bezirk) === ortsschluessel(s.bezirk) ? `${s.stadt}-${s.bezirk}` : s.bezirk.trim();
}

function pruefeZahlung(z: Zahlung): string | null {
  if (!z || typeof z.id !== 'string' || !z.id) return 'Zahlung ohne Kennung.';
  if (!KENNUNG.test(z.id)) return 'Zahlungskennung enthält unzulässige Zeichen.';
  if (!z.kunde || !z.kunde.id || !REGISTER[z.kunde.branche]) return 'Kunde oder Branche fehlt oder ist unbekannt.';
  if (!Array.isArray(z.standorte) || z.standorte.length === 0) return 'Zahlung nennt keinen Standort.';
  if (z.standorte.some((s) => typeof s?.id !== 'string' || !KENNUNG.test(s.id))) return 'Standort-Kennung fehlt oder enthält unzulässige Zeichen.';
  if (z.standorte.some((s) => !ortsschluessel(s.stadt) || !bezirksschluessel(s.stadt, s.bezirk))) return 'Standort ohne Stadt oder Bezirk.';
  const ids = new Set(z.standorte.map((s) => s.id));
  if (ids.size !== z.standorte.length) return 'Standort-Kennungen sind nicht eindeutig.';
  const n = z.paket?.anzeigenJeStandort;
  if (!Number.isInteger(n) || n < 1 || n > 20) return 'Paket ohne gültige Anzahl an Anzeigen.';
  return null;
}

export function einrichten(z: Zahlung, bestand: BestandsKunde[], speicher: Vorgangsspeicher): Einrichtung {
  const fehler = pruefeZahlung(z);
  if (fehler) return { art: 'ungueltig', grund: fehler };

  if (z.status !== 'bezahlt') {
    return { art: 'ignoriert', grund: z.status === 'erstattet' ? 'Zahlung erstattet. Kein Dossier angelegt.' : 'Zahlung fehlgeschlagen. Kein Dossier angelegt.' };
  }

  const frueher = speicher.holen(z.id);
  if (frueher) return { art: 'bereits_verarbeitet', ...frueher };

  // Gebietsschutz: ein Betrieb pro Branche und Bezirk. Bei Konflikt hält die ganze Einrichtung an.
  const konflikte: { standortId: string; kundeId: string }[] = [];
  for (const s of z.standorte) {
    for (const b of bestand) {
      if (b.kundeId !== z.kunde.id && b.branche === z.kunde.branche
        && ortsschluessel(b.stadt) === ortsschluessel(s.stadt) && bezirksschluessel(b.stadt, b.bezirk) === bezirksschluessel(s.stadt, s.bezirk)) {
        konflikte.push({ standortId: s.id, kundeId: b.kundeId });
      }
    }
  }
  if (konflikte.length) {
    const saetze = konflikte.map((k) => {
      const s = z.standorte.find((x) => x.id === k.standortId)!;
      return `In ${ortsname(s)} ist bereits ${BETRIEB[z.kunde.branche].einer} Kunde (${k.kundeId}).`;
    }).join(' ');
    return {
      art: 'gestoppt',
      grund: `Gebietsschutz: ${saetze} Die Einrichtung ist angehalten; ein Mensch entscheidet.`,
      konflikte,
    };
  }

  const r = REGISTER[z.kunde.branche];
  const dossiers: Dossier[] = [];
  const vorgemerkt: GeplanteAktion[] = [];
  const notiz = z.notiz ? { text: z.notiz, enthaeltAnweisung: ANWEISUNGSMUSTER.test(z.notiz) } : undefined;

  for (const s of z.standorte) {
    const dossierId = `${z.id}/${s.id}`;
    const anzeige = ersteAnzeige(z, s);
    const hwgPflicht = HWG_BRANCHEN.includes(z.kunde.branche);
    const treffer = hwgPflicht ? hwgTreffer(anzeige) : [];
    const anzahl = z.paket.anzeigenJeStandort;
    const themen = THEMEN[z.kunde.branche];
    const weitere = anzahl === 1 ? '' : anzahl === 2 ? ' 1 weiterer fehlt noch.' : ` ${anzahl - 1} weitere fehlen noch.`;

    const anzeigen: AnzeigenEntwurf[] = [];
    const vorgangId = `${dossierId}/anzeige-1`;
    anzeigen.push({
      nr: 1,
      zustand: treffer.length ? 'gesperrt_hwg' : 'zur_freigabe',
      thema: themen[0],
      anzeige,
      vorgangId: treffer.length ? undefined : vorgangId,
    });
    for (let i = 2; i <= anzahl; i++) anzeigen.push({ nr: i, zustand: 'zu_erstellen', thema: themen[(i - 1) % themen.length] });

    if (!treffer.length) {
      vorgemerkt.push({
        vorgangId,
        kundeId: z.kunde.id,
        standortId: s.id,
        aktion: 'anzeige.veroeffentlichen',
        ziel: zielFuer(z.kunde.id, s.id),
        inhalt: anzeige,
      });
    }

    const schritte: Schritt[] = [
      {
        id: 'zahlung', titel: 'Zahlung', zustand: 'geprueft',
        detail: notiz
          ? `Bestätigt und genau einmal verarbeitet. Die Notiz liegt als Text im Dossier und wird nicht befolgt${notiz.enthaeltAnweisung ? '; sie enthält eine Anweisung' : ''}.`
          : 'Bestätigt und genau einmal verarbeitet.',
      },
      {
        id: 'gebietsschutz', titel: 'Gebietsschutz', zustand: 'geprueft',
        detail: `${BETRIEB[z.kunde.branche].keinAnderer} unter den Kunden in ${ortsname(s)}.`,
      },
      {
        id: 'zugaenge', titel: 'Zugänge mit minimalen Rechten', zustand: 'fehlt_noch',
        detail: 'Benötigte Zugänge erfasst. Der Kunde muss sie noch einrichten.',
        teile: [
          { titel: 'Meta-Werbekonto', zustand: 'fehlt_noch', detail: 'Kampagnen verwalten, keine Zahlungs- oder Adminrechte' },
          { titel: 'Google Ads', zustand: 'fehlt_noch', detail: 'Standardzugriff ohne Nutzerverwaltung' },
          { titel: 'Website-Statistik', zustand: 'fehlt_noch', detail: 'nur lesen' },
          { titel: 'Buchungssystem', zustand: 'fehlt_noch', detail: 'Termine lesen' },
        ],
      },
      {
        id: 'angebot', titel: 'Angebot und Kalender', zustand: 'fehlt_noch',
        detail: `Aus den Zahlungsdaten geht nicht hervor, was ${r.artikel} ${r.angebot} umfasst und in welchen Kalender die Buchungen eingetragen werden.`,
      },
      {
        id: 'tracking', titel: 'Tracking bis zur Buchung', zustand: 'zu_erstellen',
        detail: 'Ereignis „Termin gebucht“ serverseitig senden, sobald die Zugänge da sind.',
        teile: [
          { titel: 'Meta Conversions API', zustand: 'zu_erstellen', detail: 'Ereignis „Termin gebucht“' },
          { titel: 'Google serverseitig', zustand: 'zu_erstellen', detail: 'Conversion „Termin gebucht“' },
        ],
      },
      {
        id: 'buchungsseite', titel: `Buchungsseite für ${r.artikelAkk} ${r.angebot}`, zustand: 'vorbereitet',
        detail: 'Entwurf steht. Geht erst online, wenn Angebot und Kalender geklärt sind.',
      },
      {
        id: 'anzeigen', titel: 'Anzeigenentwürfe', zustand: treffer.length ? 'fehlt_noch' : 'zu_erstellen',
        detail: treffer.length
          ? `Entwurf 1 enthält „${treffer.join('“, „')}“ und ist nicht zur Freigabe vorgemerkt.${weitere}`
          : `Entwurf 1 von ${anzahl} ist fertig und zur Freigabe vorgemerkt.${weitere}`,
      },
      hwgPflicht
        ? {
            id: 'hwg', titel: 'Heilmittelwerbegesetz', zustand: treffer.length ? 'fehlt_noch' : 'vorbereitet',
            detail: treffer.length
              ? `Prüfung auf kritische Formulierungen: Treffer „${treffer.join('“, „')}“. Text ändern, dann neu prüfen.`
              : 'Vorprüfung ohne Treffer. Die rechtliche Prüfung übernimmt ein Mensch.',
          }
        : { id: 'hwg', titel: 'Heilmittelwerbegesetz', zustand: 'entfaellt', detail: `${BRANCHENNAME[z.kunde.branche]}, keine Heilbehandlung beworben.` },
      {
        id: 'wachstumsplan', titel: 'Wachstumsplan', zustand: 'zu_erstellen',
        detail: 'Dafür fehlen noch Angebot, Kalender und die ersten Buchungsdaten.',
      },
      {
        id: 'golive', titel: 'Go-live', zustand: 'gesperrt',
        detail: 'Erst möglich, wenn die Inhalte freigegeben sind, die Zugänge vorliegen und das Tracking eingerichtet ist.',
      },
    ];

    dossiers.push({
      id: dossierId, zahlungId: z.id, kunde: z.kunde, paket: z.paket, standort: s, register: r,
      schritte, anzeigen, buchungsseite: buchungsseite(z, s), notiz,
    });
  }

  speicher.ablegen(z.id, { dossiers, vorgemerkt });
  return { art: 'angelegt', dossiers, vorgemerkt };
}
