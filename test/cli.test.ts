import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ordner = mkdtempSync(join(tmpdir(), 'standort-'));
const cliIn = (laeufe: string, ...args: string[]) => spawnSync('npx', ['tsx', 'src/cli.ts', ...args], { encoding: 'utf8', env: { ...process.env, STANDORT_LAEUFE: laeufe } });
const cli = (...args: string[]) => cliIn(ordner, ...args);
const V = 'zlg_bw_0001/plg/anzeige-1';

describe('Kommandozeile', () => {
  it('fehlende Argumente: Hilfe statt Absturz', () => {
    expect(cli().status).toBe(1);
    expect(cli('einrichten').stderr).toContain('Aufruf');
    expect(cli('bericht', '--kunde', 'K-048').status).toBe(1);
    expect(cli('bericht', '--kunde', 'K-048', '--kw').stderr).toContain('braucht einen Wert');
    expect(cli('bericht', '--kunde', 'K-048', '--kw', '48').stderr).toContain('JJJJ-Www');
    expect(cli('bericht', '--kunde', 'K-999', '--kw', '2026-W48').stderr).toContain('Unbekannter Kunde');
    expect(cli('einrichten', 'gibt-es-nicht.json').stderr).toContain('nicht gefunden');
    expect(cli('freigeben', V).status).toBe(1);
  });

  it('Ablauf: einrichten, ohne Freigabe abgelehnt, freigeben, einmal ausgeführt', () => {
    expect(cli('einrichten', 'daten/zahlungen/brueckwerk.json').status).toBe(0);
    expect(cli('einrichten', 'daten/zahlungen/brueckwerk.json').stdout).toContain('schon verarbeitet');
    const ohne = cli('ausfuehren', V);
    expect(ohne.status).toBe(3);
    expect(ohne.stdout).toContain('Abgelehnt. Keine Freigabe vorhanden.');
    expect(ohne.stdout).not.toMatch(/:\s*\S[^.\n]*:/);
    expect(cli('freigeben', V, '--person', 'Test').status).toBe(0);
    expect(cli('ausfuehren', V).status).toBe(0);
    expect(cli('ausfuehren', V).stdout).toContain('schon verwendet');
    expect(cli('einrichten', 'daten/zahlungen/brueckwerk-connewitz.json').stdout).toContain('Gebietsschutz');
  });

  it('Bericht mit und ohne gültige Empfehlung', () => {
    expect(cli('bericht', '--kunde', 'K-048', '--kw', '2026-W48', '--empfehlung', 'zuordnung_pruefen:ghl').status).toBe(0);
    expect(cli('bericht', '--kunde', 'K-048', '--kw', '2026-W48', '--empfehlung', 'alles_live').stderr).toContain('Unbekannte Empfehlung');
  });

  it('scheitert das Schreiben, bleibt die Zahlung offen; der zweite Aufruf legt alles an', () => {
    const laeufe = mkdtempSync(join(tmpdir(), 'standort-'));
    // Eine Datei an der Stelle des Laufordners lässt das Schreiben der Dossiers scheitern.
    writeFileSync(join(laeufe, 'zlg_bw_0001'), 'blockiert');
    const erst = cliIn(laeufe, 'einrichten', 'daten/zahlungen/brueckwerk.json');
    expect(erst.status).toBe(1);
    const vermerk = join(laeufe, 'zustand', 'verarbeitet.json');
    expect(existsSync(vermerk) ? Object.keys(JSON.parse(readFileSync(vermerk, 'utf8'))) : []).not.toContain('zlg_bw_0001');
    rmSync(join(laeufe, 'zlg_bw_0001'));
    const zweit = cliIn(laeufe, 'einrichten', 'daten/zahlungen/brueckwerk.json');
    expect(zweit.status).toBe(0);
    expect(zweit.stdout).toContain('angelegt');
    expect(existsSync(join(laeufe, 'zlg_bw_0001', 'vorgemerkt.json'))).toBe(true);
    expect(cliIn(laeufe, 'freigeben', V, '--person', 'Test').status).toBe(0);
  });

  it('eine Zahlungskennung mit Pfadanteilen schreibt nichts außerhalb der Läufe', () => {
    const wurzel = mkdtempSync(join(tmpdir(), 'standort-'));
    const laeufe = join(wurzel, 'laeufe');
    mkdirSync(laeufe);
    const z = JSON.parse(readFileSync('daten/zahlungen/brueckwerk.json', 'utf8'));
    const datei = join(wurzel, 'zahlung.json');
    writeFileSync(datei, JSON.stringify({ ...z, id: '../ausserhalb' }));
    const r = cliIn(laeufe, 'einrichten', datei);
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('unzulässige Zeichen');
    expect(existsSync(join(wurzel, 'ausserhalb'))).toBe(false);
  });

  it('Szenario: freigegeben wird als Kunde (Beispiel)', () => {
    const laeufe = mkdtempSync(join(tmpdir(), 'standort-'));
    expect(cliIn(laeufe, 'szenario').status).toBe(0);
    const probe = readFileSync(join(laeufe, 'szenario', 'freigabe-probe.json'), 'utf8');
    expect(probe).toContain('Kunde (Beispiel)');
    expect(probe).not.toContain('Strategist');
    expect(probe).not.toMatch(/Abgelehnt:|abgelaufen/);
  });
});
