import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ordner = mkdtempSync(join(tmpdir(), 'standort-'));
const cli = (...args: string[]) => spawnSync('npx', ['tsx', 'src/cli.ts', ...args], { encoding: 'utf8', env: { ...process.env, STANDORT_LAEUFE: ordner } });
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
    expect(ohne.stdout).toContain('Keine Freigabe');
    expect(cli('freigeben', V, '--person', 'Test').status).toBe(0);
    expect(cli('ausfuehren', V).status).toBe(0);
    expect(cli('ausfuehren', V).stdout).toContain('schon verwendet');
    expect(cli('einrichten', 'daten/zahlungen/brueckwerk-connewitz.json').stdout).toContain('Gebietsschutz');
  });

  it('Bericht mit und ohne gültige Empfehlung', () => {
    expect(cli('bericht', '--kunde', 'K-048', '--kw', '2026-W48', '--empfehlung', 'zuordnung_pruefen:ghl').status).toBe(0);
    expect(cli('bericht', '--kunde', 'K-048', '--kw', '2026-W48', '--empfehlung', 'alles_live').stderr).toContain('Unbekannte Empfehlung');
  });
});
