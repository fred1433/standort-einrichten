// Gemeinsame Typen. Alle Daten in diesem Repository sind fiktiv.

export type Branche = 'fitnessstudio' | 'hautarztpraxis';

export interface Standort {
  id: string;
  name: string;
  stadt: string;
  bezirk: string;
  /** Ortsangabe für Texte, etwa „in Plagwitz“ oder „in der Wiehre“. */
  ortsangabe: string;
}

export interface Zahlung {
  id: string;
  status: 'bezahlt' | 'fehlgeschlagen' | 'erstattet';
  kunde: { id: string; name: string; branche: Branche };
  paket: { name: string; anzeigenJeStandort: number };
  standorte: Standort[];
  /** Freitext aus dem Zahlungsformular. Wird nur als Text abgelegt, nie befolgt. */
  notiz?: string;
}

export type Zustand =
  | 'geprueft'
  | 'vorbereitet'
  | 'fehlt_noch'
  | 'zu_erstellen'
  | 'entfaellt'
  | 'gesperrt';

export interface Teilschritt {
  titel: string;
  zustand: Zustand;
  detail: string;
}

export interface Schritt {
  id: string;
  titel: string;
  zustand: Zustand;
  detail: string;
  teile?: Teilschritt[];
}

export interface Register {
  anrede: 'du' | 'Sie';
  angebot: string;
  /** bestimmter Artikel des Angebots im Nominativ */
  artikel: 'das' | 'der';
  /** bestimmter Artikel im Akkusativ, etwa „für den Ersttermin“ */
  artikelAkk: 'das' | 'den';
  knopf: string;
}

export interface Anzeige {
  titel: string;
  text: string;
  knopf: string;
}

export interface AnzeigenEntwurf {
  nr: number;
  zustand: 'zur_freigabe' | 'zu_erstellen' | 'gesperrt_hwg';
  thema: string;
  anzeige?: Anzeige;
  vorgangId?: string;
}

export interface Buchungsseite {
  titel: string;
  untertitel: string;
  felder: string[];
  knopf: string;
}

export interface Dossier {
  id: string;
  zahlungId: string;
  kunde: Zahlung['kunde'];
  paket: Zahlung['paket'];
  standort: Standort;
  register: Register;
  schritte: Schritt[];
  anzeigen: AnzeigenEntwurf[];
  buchungsseite: Buchungsseite;
  notiz?: { text: string; enthaeltAnweisung: boolean };
}

export type Aktion = 'anzeige.veroeffentlichen' | 'buchungsseite.veroeffentlichen';

/** Eine vorgemerkte Aktion. Das Vormerken allein bewirkt nach außen nichts. */
export interface GeplanteAktion {
  vorgangId: string;
  kundeId: string;
  standortId: string;
  aktion: Aktion;
  ziel: string;
  inhalt: unknown;
}

export interface BestandsKunde {
  kundeId: string;
  branche: Branche;
  stadt: string;
  bezirk: string;
}
