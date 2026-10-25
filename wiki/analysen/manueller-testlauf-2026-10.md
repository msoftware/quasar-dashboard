---
typ: analyse
quellen:
  - docs/manueller-testplan.md
  - packages/dashboard/src/stores/explore.ts
  - packages/dashboard/src/stores/dashboard-view.ts
  - packages/dashboard/src/composables/useDirtyGuard.ts
  - packages/dashboard/src/utils/native-filters.ts
  - packages/dashboard/src/viz/shared/query.ts
  - CHANGELOG.md
aktualisiert: 2026-10-25
tags: [test, manuell, frontend, dashboard]
---

# Manueller Testlauf 2026-10

Der [manuelle Testplan](../../docs/manueller-testplan.md) (443 Fälle, Abschnitte U bis N) wurde
zweimal vollständig im Browser ausgeführt, gegen das Java-Backend (Gespräch, 2026-10-22 bis
2026-10-25). Die Seite hält fest, was beide Läufe fanden, wie es behoben wurde und welche
Entscheidungen dahinterstehen.

## Ergebnisse

| Lauf | Stand              |  ✅ |  ⚠️ |  ❌ |  ⏭️ | Folge-Commits                                         |
| ---- | ------------------ | --: | --: | --: | --: | ----------------------------------------------------- |
| 1    | `b92a961` (22.10.) | 406 |  30 |   6 |   1 | `4c061f5`, `3ada633`, `09bcdb7`, `5ae2c43`, `fc7e735` |
| 2    | `fc7e735` (25.10.) | 432 |  10 |   0 |   1 | `f4261fd`, `e3fe9eb`                                  |

Übersprungen war beide Male J-10 (kein Excel vorhanden). Die verbleibenden ⚠️ des zweiten Laufs sind
Grenzen der Automatisierung: Bildschirmleser, Browser-Zoom, zweiter Browser, Escape im echten
Vollbild, ein voller Tastatur-Durchgang, Blättern bei nur vier Datasets.

## Fehler des ersten Laufs

| Fall  | Befund                                                                   | Behebung (`4c061f5`)                                                                                       |
| ----- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| D-040 | Metrik-Chip und Sortierung zeigten `total_revenue` statt „Total revenue“ | Anzeigename gespeicherter Metriken in `MetricControl` und `OrderByControl`                                 |
| D-164 | Spaltenbreite der Tabelle wirkte nicht                                   | festes Tabellen-Layout (`table-layout: fixed`)                                                             |
| G-15  | Ablegen nahe am rechten Rand ragte über das Raster                       | `x` wird auf `columns - w` begrenzt                                                                        |
| G-22  | Pfeiltaste ließ sich nicht rückgängig machen                             | Kompaktierung meldet `{ record: false }`, kein eigener Undo-Schritt                                        |
| M-06  | Listen verbreiterten die Seite unter 1.024 px                            | Klasse `.qd-page-stack`, breite Tabellen scrollen innen                                                    |
| D-243 | Torte zeigte „Sonstige“ bei Limit 3                                      | kein Fehler: Folge von Befund 4 des [Code-Reviews](code-review-2026-10.md); Testplan angepasst (`3ada633`) |

Aus den 30 ⚠️ wurden 19 Verbesserungen (`09bcdb7`), darunter Leerzustand der Listensuche,
Pflichtfeld-Meldungen, Meldung bei gleicher Spalte in Zeilen und Spalten der Pivot-Tabelle,
vollständige Werte in Tooltips, Namen statt API-Werte im Filter-Indikator und ein Menü „Zu … hinzufügen“
im Dataset-Panel als Tastatur-Alternative zum Ziehen. Die Demo merkt sich den Dunkelmodus
(`5ae2c43`).

## Befunde des zweiten Laufs

Alle behoben in `f4261fd`:

- **B-09/B-20:** Der Builder über ein Dataset geöffnet galt sofort als geändert. Neue Charts
  vergleichen jetzt mit `pristineParams`, dem Stand direkt nach der Dataset-Wahl.
- **D-056:** „Doppelte Bezeichnung“ nannte `count` statt „Count“ (`metricDisplayName`).
- **H-43:** Der Filter-Indikator zählte Time Grain auch bei Charts ohne Zeitachse. Neuer Grund
  `no_time_axis` ([Native Filter](../konzepte/native-filter.md)).
- **Dialog „Ungespeicherte Änderungen“ ohne Änderung**, einmal beobachtet und nicht reproduzierbar.
  Die Analyse ergab zwei Ursachen: das Schreiben von `?native_filters=` im Bearbeitungsmodus (stand
  als bekanntes Problem in Handbuch und FAQ) und das Schließen von Lücken eines gespeicherten Layouts
  ([Dashboard-Layout](../konzepte/dashboard-layout.md)).

## Entscheidungen

- **Dirty bei neuen Charts:** Die Dataset-Wahl allein ist keine Änderung, auch nicht das erste
  Dataset eines leeren Builders. Ein Wechsel auf ein zweites Dataset ist eine.
- **Leave-Guard:** Nicht nur den Pfad vergleichen, denn `/explore?dataset=1` → `?dataset=2` ist ein
  echtes Verlassen. Stattdessen nennt die Komponente die Query-Schlüssel, die sie selbst schreibt
  (`ignoreQueryKeys`).
- **Time Grain:** Ob ein Raster wirkt, entscheidet dieselbe Regel wie in beiden Backends (erste
  zeitliche Spalte in `columns` einer Aggregat-Query). `usesTimeGrain` baut die Queries probeweise,
  statt die Regel je Plugin nachzubilden.
- **Jeder Fix mit Test, der am alten Code scheitert.** Das wurde für die drei Dialog-Fehler
  ausdrücklich geprüft (Unit-, Browser- und E2E-Test).

## Siehe auch

- [Teststrategie](../konzepte/teststrategie.md)
- [Code-Review 2026-10](code-review-2026-10.md)
- [Bekannte Probleme](bekannte-probleme.md)
- [Native Filter](../konzepte/native-filter.md)
- [Dashboard-Layout](../konzepte/dashboard-layout.md)
