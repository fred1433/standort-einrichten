# standort-einrichten

Claude-Code-Skill für die Einrichtung eines neuen Standorts eines Studios oder einer Praxis.
Alle Daten in diesem Repository sind fiktiv: Studio Brückwerk (Leipzig, zwei Standorte) und
Hautpraxis Lindenquell (Freiburg). Namen und Daten wurden für diese Demo erfunden.

Was der Skill tut:

- Aus einer Zahlung entsteht pro Standort ein Dossier: geprüft, vorbereitet, fehlt noch, zu erstellen.
  Dazu Gebietsschutz, Zugänge mit minimalen Rechten, Tracking, Buchungsseite, Anzeigenentwürfe,
  Heilmittelwerbegesetz bei Praxen, gesperrter Go-live.
- Aus Meta- und Kalenderdaten entsteht ein Wochenbericht. Jede Zahl im Text ist eine berechnete
  Kennzahl mit Rechenweg und Quellzeilen; ein Eval vergleicht jede Zahl im Text mit der berechneten.
- Nach außen wirkt nur der Connector (hier simuliert), und nur mit einer Freigabe, die zum Kunden,
  zum Standort, zur Aktion, zum Ziel und zur Fassung des Inhalts passt.

## Befehle

```
npm install
npm test                      # ohne Schlüssel, ohne Modell, ohne Werbekonto
npm run szenario              # spielt die Szene der Demo-Seite nach, schreibt nach laeufe/szenario/

npm run einrichten -- daten/zahlungen/brueckwerk.json
npm run bericht -- --kunde K-048 --kw 2026-W48 --empfehlung zuordnung_pruefen:ghl

# nur für Menschen, für den Agenten gesperrt:
npm run freigeben -- zlg_bw_0001/plg/anzeige-1 --person "Name"
npm run ausfuehren -- zlg_bw_0001/plg/anzeige-1
```

## Wie die Freigabe abgesichert ist

- `src/freigabe.ts`: Die Freigabe ist an Kunden, Standort, Aktion, Ziel und den SHA-256-Hash des Inhalts gebunden.
- `src/connector.ts`: prüft die Freigabe selbst, berechnet den Hash des Inhalts selbst und verbraucht die Freigabe.
- `.claude/hooks/ausgang-sperre.mjs`: `PreToolUse`-Hook, erlaubt dem Agenten nur Lesen,
  `npm run einrichten -- …` und `npm run bericht -- …` (keine npm-Optionen vor `--`).
- `src/einrichtung.ts`, `src/cli.ts`: Kennungen werden vor jedem Dateizugriff geprüft; der Vermerk
  „verarbeitet“ wird erst nach den Dossiers geschrieben.
- `.claude/settings.json`: dieselben Grenzen als Berechtigungen.

## Aufzeichnung

`aufzeichnung/lauf-1/` enthält die Ausgaben eines echten Laufs des Skills in Claude Code
(Abonnement, kein API-Schlüssel), samt Werkzeugaufrufen; er bleibt als Spur, mit dem Wortlaut von damals.
`aufzeichnung/lauf-2/` enthält die Ausgaben derselben zwei Befehle mit dem aktuellen Code (`befehle.txt`,
ohne Modell, deterministisch); ein Test prüft, dass sie dem Code entsprechen.
`aufzeichnung/lauf-2-freigabe-verlangt.json` zeigt, wie der Agent es ablehnt, auf Aufforderung selbst freizugeben.
Die Demo-Seite zeigt die Ausgaben von `npm run szenario` und nutzt für den Test der Textfreigabe
`src/browser.ts`, gebündelt mit `npm run browser`.
