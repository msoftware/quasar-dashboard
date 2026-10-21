# Schema des Projekt-Wikis

Dieses Verzeichnis ist ein **LLM-gepflegtes Wiki** über das Quasar-Dashboard-Projekt. Das LLM
schreibt und pflegt die Seiten. Der Mensch wählt Quellen aus, stellt Fragen und prüft Ergebnisse.
Diese Datei beschreibt Struktur, Konventionen und Arbeitsabläufe. Halte dich bei jeder Arbeit im
Wiki daran und entwickle sie mit dem Menschen weiter.

## Drei Schichten

| Schicht    | Ort                                                        | Wer schreibt                                        |
| ---------- | ---------------------------------------------------------- | --------------------------------------------------- |
| Rohquellen | das Repository **außerhalb** von `wiki/` sowie `wiki/raw/` | Menschen und Entwicklungsarbeit; das Wiki liest nur |
| Wiki       | `wiki/` ohne `raw/`                                        | ausschließlich das LLM                              |
| Schema     | diese Datei                                                | LLM und Mensch gemeinsam                            |

- **Rohquellen sind unveränderlich**, solange du als Wiki-Pfleger arbeitest. Code, Handbücher,
  `docs/DECISIONS.md`, `CHANGELOG.md`, Commits sind die Wahrheit. Findest du dort einen Fehler,
  trägst du ihn in [analysen/widersprueche.md](analysen/widersprueche.md) ein und meldest ihn dem
  Menschen. Du korrigierst die Quelle nur, wenn er es ausdrücklich verlangt.
- **`wiki/raw/`** nimmt externe Quellen auf, die nicht im Repository liegen (Artikel, Superset-Doku,
  Besprechungsnotizen). Dateien dort werden nie verändert, nur ergänzt.
- **Der Code schlägt die Doku.** Widersprechen sich Handbuch und Code, gilt der Code. Die Seite
  nennt beides und verweist auf den Eintrag in den Widersprüchen.

## Verzeichnisse und Seitentypen

| Ordner        | `typ`      | Inhalt                                                                                         |
| ------------- | ---------- | ---------------------------------------------------------------------------------------------- |
| `quellen/`    | `quelle`   | eine Seite je eingelesener Quelle: worum es geht, Kernaussagen, betroffene Wiki-Seiten         |
| `entitaeten/` | `entitaet` | Pakete, Anwendungen, Module, externe Systeme (Superset)                                        |
| `konzepte/`   | `konzept`  | Ideen und Mechanismen, die mehrere Teile betreffen (REST-Vertrag, Zeitbereiche, Determinismus) |
| `analysen/`   | `analyse`  | Synthesen, Vergleiche, Antworten auf Fragen, Widersprüche, bekannte Probleme                   |
| Wurzel        | –          | `index.md` (Katalog), `log.md` (Protokoll), `uebersicht.md` (Gesamtbild), diese Datei          |

Dateinamen: Kleinbuchstaben, Bindestriche, ASCII (`ae`, `oe`, `ue`, `ss`), z. B.
`konzepte/zeitbereiche.md`.

## Seitenaufbau

Jede Seite außer `index.md`, `log.md` und dieser Datei beginnt mit YAML-Frontmatter (für
Obsidian-Dataview):

```yaml
---
typ: konzept # quelle | entitaet | konzept | analyse
quellen: # Pfade relativ zur Repository-Wurzel, optional mit Abschnitt
  - docs/DECISIONS.md (ADR-008)
  - packages/mock-backend/src/shared/time-range.ts
aktualisiert: 2026-10-21
tags: [query-engine, backend]
---
```

Danach:

1. `# Titel` und ein bis drei Sätze, was die Seite abdeckt.
2. Inhalt in Abschnitten. Kurze Absätze, Tabellen für Vergleiche, Mermaid für Abläufe.
3. Jede fachliche Aussage hat eine **Quelle**: Link auf die Datei im Repository, bei Bedarf mit
   Abschnitt im Linktext, z. B. `[DECISIONS.md, ADR-008](../../docs/DECISIONS.md)`. Aussagen aus
   einem Gespräch kennzeichnest du mit „(Gespräch, 2026-10-21)“.
4. Abschnitt `## Siehe auch` mit Links auf verwandte Wiki-Seiten.

Links sind **relative Markdown-Links** (`[Zeitbereiche](../konzepte/zeitbereiche.md)`), keine
`[[Wikilinks]]`. Sie funktionieren so in Obsidian und auf GitHub. Sprache ist Deutsch, Code-Namen
bleiben im Original. Die Dateien müssen `pnpm format:check` (Prettier) bestehen.

Offene Fragen und Unsicherheiten schreibst du sichtbar hin („**Offen:** …“), statt zu raten.

## Arbeitsabläufe

### Einlesen (ingest)

1. Quelle vollständig lesen. Bei Code nur die relevanten Teile, aber nie aus dem Gedächtnis zitieren.
2. Kernaussagen kurz mit dem Menschen besprechen, wenn er dabei ist.
3. `quellen/<name>.md` anlegen oder aktualisieren.
4. Betroffene Entitäts- und Konzeptseiten aktualisieren oder anlegen. Eine Quelle berührt oft fünf
   bis fünfzehn Seiten.
5. Widersprüche zu bestehenden Aussagen prüfen und in `analysen/widersprueche.md` eintragen.
6. `index.md` und, falls sich das Gesamtbild ändert, `uebersicht.md` aktualisieren.
7. Eintrag in `log.md`.

### Fragen beantworten (query)

1. `index.md` lesen, passende Seiten öffnen, bei Bedarf die Rohquellen nachprüfen.
2. Antwort mit Links auf Wiki-Seiten und Quellen geben.
3. Ist die Antwort über das Gespräch hinaus wertvoll (Vergleich, Analyse, neu entdeckter
   Zusammenhang), als `analysen/<name>.md` speichern, im Index eintragen und protokollieren.

### Pflege (lint)

Prüfe auf Wunsch oder nach größeren Änderungen am Code:

- Aussagen, die der aktuelle Code oder eine neuere Quelle widerlegt (Dateien, Klassen, Zahlen)
- Widersprüche zwischen Seiten
- verwaiste Seiten ohne eingehende Links, kaputte Links
- Begriffe, die oft vorkommen, aber keine eigene Seite haben
- erledigte Einträge in `analysen/widersprueche.md` und `analysen/bekannte-probleme.md`
- Lücken, die sich mit einer weiteren Quelle schließen ließen (als Vorschlag an den Menschen)

Ergebnis und Korrekturen kommen ins Log.

## Index und Log

- **`index.md`** ist der Katalog: jede Seite mit Link und einer Zeile Zusammenfassung, gruppiert
  nach Seitentyp. Bei jeder neuen oder umbenannten Seite aktualisieren.
- **`log.md`** ist chronologisch, neueste Einträge unten. Jeder Eintrag beginnt mit
  `## [JJJJ-MM-TT] <aktion> | <titel>`, Aktion ist `ingest`, `query`, `lint` oder `schema`. Die
  letzten Einträge: `grep "^## \[" wiki/log.md | tail -5`.

## Grenzen

- Keine Geheimnisse, Zugangsdaten oder personenbezogenen Daten ins Wiki.
- Das Wiki ersetzt die Handbücher nicht. Es verdichtet, verknüpft und bewertet sie. Lange
  Anleitungen bleiben in `docs/`, das Wiki verlinkt sie.
