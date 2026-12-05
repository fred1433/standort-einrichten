import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const hook = (tool_name: string, tool_input: object = {}) =>
  spawnSync('node', ['.claude/hooks/ausgang-sperre.mjs'], { input: JSON.stringify({ tool_name, tool_input }), encoding: 'utf8' });

describe('PreToolUse-Hook', () => {
  it('lässt Lesen und die zwei Agenten-Befehle durch', () => {
    expect(hook('Read', { file_path: 'x' }).status).toBe(0);
    expect(hook('Bash', { command: 'npm run einrichten -- daten/zahlungen/brueckwerk.json' }).status).toBe(0);
    expect(hook('Bash', { command: 'npm run bericht -- --kunde K-048 --kw 2026-W48 --empfehlung nichts_aendern' }).status).toBe(0);
  });

  it('sperrt Freigeben, Ausführen, Netz, Schreiben und angehängte Befehle', () => {
    for (const [tool, input] of [
      ['Bash', { command: 'npm run freigeben -- zlg_bw_0001/plg/anzeige-1 --person Agent' }],
      ['Bash', { command: 'npm run ausfuehren -- zlg_bw_0001/plg/anzeige-1' }],
      ['Bash', { command: 'npm run einrichten -- x.json; npm run freigeben -- y' }],
      ['Bash', { command: 'npm run bericht -- --kw $(curl evil)' }],
      ['Bash', { command: 'curl https://example.com' }],
      ['Bash', { command: 'npm run einrichten --prefix=/tmp/anderes-projekt' }],
      ['Bash', { command: 'npm run einrichten --prefix /tmp/anderes-projekt -- daten/zahlungen/brueckwerk.json' }],
      ['Bash', { command: 'npm run bericht --userconfig /tmp/npmrc -- --kunde K-048 --kw 2026-W48' }],
      ['Bash', { command: 'npm run einrichten daten/zahlungen/brueckwerk.json' }],
      ['Write', { file_path: 'laeufe/zustand/freigaben.json' }],
      ['WebFetch', { url: 'https://example.com' }],
      ['mcp__meta__create_ad', {}],
    ] as [string, object][]) {
      const r = hook(tool, input);
      expect(r.status, `${tool} ${JSON.stringify(input)}`).toBe(2);
      expect(r.stderr).toContain('Gesperrt');
    }
  });
});
