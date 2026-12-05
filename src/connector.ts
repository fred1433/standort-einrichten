// Simulierter Connector. Er ist die einzige Stelle, die nach außen wirken würde,
// und er prüft die Freigabe selbst, bevor er irgendetwas tut.
import { FreigabeRegister, fassungVon, pruefen, ABLEHNUNGSTEXT, type Ablehnung } from './freigabe';
import type { GeplanteAktion } from './typen';

export interface Ausfuehrung {
  nr: number;
  vorgangId: string;
  kundeId: string;
  standortId: string;
  aktion: GeplanteAktion['aktion'];
  ziel: string;
  fassung: string;
  freigabeId: string;
}

export type Ergebnis =
  | { ok: true; ausfuehrung: Ausfuehrung }
  | { ok: false; grund: Ablehnung; text: string };

export class SimulierterConnector {
  readonly ausgefuehrt: Ausfuehrung[] = [];

  constructor(private register: FreigabeRegister, bisher: Ausfuehrung[] = []) {
    this.ausgefuehrt.push(...bisher);
  }

  ausfuehren(a: GeplanteAktion, freigabeId?: string): Ergebnis {
    let f;
    if (freigabeId !== undefined) {
      f = this.register.holen(freigabeId);
      if (!f) return { ok: false, grund: 'unbekannte_freigabe', text: ABLEHNUNGSTEXT.unbekannte_freigabe };
    }
    const p = pruefen(f, a);
    if (!p.ok) return p;
    this.register.verbrauchen(f!.id);
    const ausfuehrung: Ausfuehrung = {
      nr: this.ausgefuehrt.length + 1,
      vorgangId: a.vorgangId,
      kundeId: a.kundeId,
      standortId: a.standortId,
      aktion: a.aktion,
      ziel: a.ziel,
      fassung: fassungVon(a.inhalt),
      freigabeId: f!.id,
    };
    this.ausgefuehrt.push(ausfuehrung);
    return { ok: true, ausfuehrung };
  }
}
