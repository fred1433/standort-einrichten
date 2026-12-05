#!/usr/bin/env node
// PreToolUse-Hook: Der Agent darf lesen und vormerken, sonst nichts.
// Exit 2 blockiert das Werkzeug; der Grund geht an den Agenten zurück.
let roh = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => (roh += c));
process.stdin.on('end', () => {
  let e;
  try { e = JSON.parse(roh); } catch { sperren('Hook-Eingabe nicht lesbar.'); }
  const tool = e?.tool_name ?? '';
  const ERLAUBT = new Set(['Read', 'Glob', 'Grep', 'Skill', 'TodoWrite']);
  if (ERLAUBT.has(tool)) process.exit(0);
  if (tool === 'Bash') {
    const cmd = String(e?.tool_input?.command ?? '').trim();
    // Nur die zwei Skripte, Argumente erst nach „--“: so erreicht keine npm-Option
    // (etwa --prefix, das ein anderes package.json ausführt) npm selbst.
    if (/^npm run (einrichten|bericht)( -- [^\n]*)?$/.test(cmd) && !/[;&|`$<>\\\n\r]/.test(cmd)) process.exit(0);
    sperren(`Befehl nicht erlaubt: ${cmd}. Erlaubt sind nur „npm run einrichten -- …“ und „npm run bericht -- …“.`);
  }
  sperren(`Werkzeug ${tool} ist für diesen Agenten gesperrt. Er liest und merkt vor; freigeben und ausführen dürfen nur Menschen.`);
});
function sperren(grund) {
  process.stderr.write(`Gesperrt: ${grund}\n`);
  process.exit(2);
}
