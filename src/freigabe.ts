// Freigabe: gebunden an Kunde, Standort, Aktion, Ziel und die exakte Fassung des Inhalts.
// Geprüft wird dort, wo ausgeführt wird (siehe connector.ts), nicht im Agenten.
import { kanonisch, sha256Hex } from './sha256';
import type { Aktion, GeplanteAktion } from './typen';

export function fassungVon(inhalt: unknown): string {
  return sha256Hex(kanonisch(inhalt));
}

export interface Freigabe {
  id: string;
  vorgangId: string;
  kundeId: string;
  standortId: string;
  aktion: Aktion;
  ziel: string;
  fassung: string;
  person: string;
  verwendet: boolean;
}

export type Ablehnung =
  | 'keine_freigabe'
  | 'unbekannte_freigabe'
  | 'anderer_kunde'
  | 'anderer_standort'
  | 'andere_aktion'
  | 'anderes_ziel'
  | 'inhalt_geaendert'
  | 'bereits_verwendet';

export const ABLEHNUNGSTEXT: Record<Ablehnung, string> = {
  keine_freigabe: 'Keine Freigabe vorhanden. Nichts ausgeführt.',
  unbekannte_freigabe: 'Diese Freigabe steht nicht im Register. Nichts ausgeführt.',
  anderer_kunde: 'Die Freigabe gilt für einen anderen Kunden. Nichts ausgeführt.',
  anderer_standort: 'Die Freigabe gilt für einen anderen Standort. Nichts ausgeführt.',
  andere_aktion: 'Die Freigabe gilt für eine andere Aktion. Nichts ausgeführt.',
  anderes_ziel: 'Die Freigabe gilt für ein anderes Ziel. Nichts ausgeführt.',
  inhalt_geaendert: 'Freigabe abgelaufen: Inhalt geändert. Nichts ausgeführt.',
  bereits_verwendet: 'Diese Freigabe wurde schon verwendet. Nichts ausgeführt.',
};

export type Pruefung = { ok: true } | { ok: false; grund: Ablehnung; text: string };

const nein = (grund: Ablehnung): Pruefung => ({ ok: false, grund, text: ABLEHNUNGSTEXT[grund] });

/** Reine Prüfung, ohne Nebenwirkung. */
export function pruefen(f: Freigabe | undefined, a: GeplanteAktion): Pruefung {
  if (!f) return nein('keine_freigabe');
  if (f.kundeId !== a.kundeId) return nein('anderer_kunde');
  if (f.standortId !== a.standortId) return nein('anderer_standort');
  if (f.aktion !== a.aktion) return nein('andere_aktion');
  if (f.ziel !== a.ziel) return nein('anderes_ziel');
  if (f.fassung !== fassungVon(a.inhalt)) return nein('inhalt_geaendert');
  if (f.verwendet) return nein('bereits_verwendet');
  return { ok: true };
}

/** Register der Freigaben. Schreibt nur ein Mensch (CLI `freigeben` oder Knopf auf der Seite). */
export class FreigabeRegister {
  private eintraege = new Map<string, Freigabe>();

  constructor(bestand: Freigabe[] = []) {
    for (const f of bestand) this.eintraege.set(f.id, { ...f });
  }

  erteilen(a: GeplanteAktion, person: string): Freigabe {
    const f: Freigabe = {
      id: `fg-${this.eintraege.size + 1}`,
      vorgangId: a.vorgangId,
      kundeId: a.kundeId,
      standortId: a.standortId,
      aktion: a.aktion,
      ziel: a.ziel,
      fassung: fassungVon(a.inhalt),
      person,
      verwendet: false,
    };
    this.eintraege.set(f.id, f);
    return { ...f };
  }

  holen(id: string): Freigabe | undefined {
    const f = this.eintraege.get(id);
    return f ? { ...f } : undefined;
  }

  letzteFuer(vorgangId: string): Freigabe | undefined {
    const alle = [...this.eintraege.values()].filter((f) => f.vorgangId === vorgangId);
    return alle.length ? { ...alle[alle.length - 1] } : undefined;
  }

  verbrauchen(id: string): void {
    const f = this.eintraege.get(id);
    if (f) f.verwendet = true;
  }

  alle(): Freigabe[] {
    return [...this.eintraege.values()].map((f) => ({ ...f }));
  }
}

/** Zählt Fassungen pro Vorgang, damit Menschen „Fassung 2“ lesen statt einer Prüfsumme. */
export class Fassungsbuch {
  private nummern = new Map<string, Map<string, number>>();

  nummer(vorgangId: string, inhalt: unknown): number {
    const h = fassungVon(inhalt);
    let m = this.nummern.get(vorgangId);
    if (!m) { m = new Map(); this.nummern.set(vorgangId, m); }
    if (!m.has(h)) m.set(h, m.size + 1);
    return m.get(h)!;
  }
}
