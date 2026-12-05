import { readFileSync } from 'node:fs';
import type { BestandsKunde, Zahlung } from '../src/typen';
import type { KalenderDaten, MetaDaten } from '../src/bericht';

export const json = <T>(p: string): T => JSON.parse(readFileSync(p, 'utf8')) as T;
export const zahlung = (name: string) => json<Zahlung>(`daten/zahlungen/${name}.json`);
export const bestand = () => json<{ kunden: BestandsKunde[] }>('daten/bestand.json').kunden;
export const meta = () => json<MetaDaten>('daten/meta/brueckwerk.json');
export const kalender = () => json<KalenderDaten>('daten/kalender/brueckwerk.json');
