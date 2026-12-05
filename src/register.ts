// Sprachregister pro Branche: Studio duzt und bietet ein Probetraining an,
// eine Praxis siezt und vergibt einen Ersttermin.
import type { Branche, Register } from './typen';

export const REGISTER: Record<Branche, Register> = {
  fitnessstudio: { anrede: 'du', angebot: 'Probetraining', artikel: 'das', artikelAkk: 'das', knopf: 'Probetraining buchen' },
  hautarztpraxis: { anrede: 'Sie', angebot: 'Ersttermin', artikel: 'der', artikelAkk: 'den', knopf: 'Ersttermin vereinbaren' },
};

export const BRANCHENNAME: Record<Branche, string> = {
  fitnessstudio: 'Fitnessstudio',
  hautarztpraxis: 'Hautarztpraxis',
};

/** Für Sätze wie „Kein anderes Fitnessstudio …“ und „bereits ein Fitnessstudio …“. */
export const BETRIEB: Record<Branche, { keinAnderer: string; einer: string }> = {
  fitnessstudio: { keinAnderer: 'Kein anderes Fitnessstudio', einer: 'ein Fitnessstudio' },
  hautarztpraxis: { keinAnderer: 'Keine andere Hautarztpraxis', einer: 'eine Hautarztpraxis' },
};

/** Branchen, deren Werbung unter das Heilmittelwerbegesetz fallen kann. */
export const HWG_BRANCHEN: Branche[] = ['hautarztpraxis'];
