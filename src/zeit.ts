// Kalenderwochen nach ISO 8601, gerechnet in Europe/Berlin.
export const BERLIN = 'Europe/Berlin';

export interface Kw { jahr: number; woche: number }

function teile(ms: number, tz: string) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const p: Record<string, number> = {};
  for (const t of f.formatToParts(new Date(ms))) if (t.type !== 'literal') p[t.type] = Number(t.value);
  return p as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

export function lokalesDatum(ms: number, tz: string): string {
  const p = teile(ms, tz);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

function versatz(ms: number, tz: string): number {
  const p = teile(ms, tz);
  const alsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return alsUtc - Math.floor(ms / 1000) * 1000;
}

/** Lokale Zeit ohne Versatz („2026-11-29T19:00“) in einer Zeitzone als Zeitpunkt. */
export function lokalZuMs(lokal: string, tz: string): number {
  const schaetzung = Date.parse(`${lokal}:00Z`);
  if (Number.isNaN(schaetzung)) throw new Error(`Ungültige lokale Zeit: ${lokal}`);
  let ms = schaetzung - versatz(schaetzung, tz);
  ms = schaetzung - versatz(ms, tz);
  return ms;
}

export function isoWoche(datum: string): Kw {
  const [y, m, d] = datum.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  const tag = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - tag + 3);
  const jahr = t.getUTCFullYear();
  const jan4 = new Date(Date.UTC(jahr, 0, 4));
  const ersterDo = Date.UTC(jahr, 0, 4 - ((jan4.getUTCDay() + 6) % 7) + 3);
  return { jahr, woche: 1 + Math.round((t.getTime() - ersterDo) / 604800000) };
}

export function kwBerlin(ms: number): Kw {
  return isoWoche(lokalesDatum(ms, BERLIN));
}

export const kwSchluessel = (k: Kw) => `${k.jahr}-W${String(k.woche).padStart(2, '0')}`;

export function kwLesen(text: string): Kw {
  const m = /^(\d{4})-W(\d{2})$/.exec(text ?? '');
  if (!m) throw new Error(`Kalenderwoche im Format JJJJ-Www erwartet, zum Beispiel 2026-W48 (erhalten: ${text ?? 'nichts'}).`);
  const k = { jahr: Number(m[1]), woche: Number(m[2]) };
  if (k.woche < 1 || k.woche > 53 || kwSchluessel(isoWoche(tageDer(k)[3])) !== kwSchluessel(k)) throw new Error(`Diese Kalenderwoche gibt es nicht: ${text}.`);
  return k;
}

/** Die sieben Tage (Montag bis Sonntag) einer ISO-Woche als JJJJ-MM-TT. */
export function tageDer(k: Kw): string[] {
  const jan4 = new Date(Date.UTC(k.jahr, 0, 4));
  const montag = Date.UTC(k.jahr, 0, 4 - ((jan4.getUTCDay() + 6) % 7)) + (k.woche - 1) * 604800000;
  return Array.from({ length: 7 }, (_, i) => new Date(montag + i * 86400000).toISOString().slice(0, 10));
}

export function vorwoche(k: Kw, n = 1): Kw {
  const montag = Date.parse(`${tageDer(k)[0]}T12:00:00Z`) - n * 604800000;
  return isoWoche(new Date(montag).toISOString().slice(0, 10));
}
