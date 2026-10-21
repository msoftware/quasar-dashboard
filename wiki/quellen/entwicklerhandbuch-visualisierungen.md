---
typ: quelle
quellen:
  - docs/developer-guide/08-visualisierungen/README.md
  - docs/developer-guide/08-visualisierungen/control-panel.md
  - docs/developer-guide/08-visualisierungen/eingebaute-typen.md
  - docs/developer-guide/08-visualisierungen/eigenen-typ-erstellen.md
aktualisiert: 2026-10-21
tags: [frontend, viz]
---

# Quelle: Entwicklerhandbuch, Kapitel 8 „Visualisierungen“

Vier Dateien zur Plugin-Architektur der Visualisierungen: Schnittstelle, Lebenszyklus und Registry
(`README.md`), deklarative Einstellungen (`control-panel.md`), die acht eingebauten Typen
(`eingebaute-typen.md`) und ein vollständiges Beispiel für einen eigenen Typ in zwei Varianten
(`eigenen-typ-erstellen.md`).

Ordner:
[docs/developer-guide/08-visualisierungen/](../../docs/developer-guide/08-visualisierungen/README.md)

## Kernaussagen

- Ein Viz-Plugin besteht aus Name, Icon, Control-Panel, Standardwerten, Validierung, `buildQuery`,
  Komponente und optional `csvQueryIndex`; `transformProps` ist eine Konvention.
- Der Tab eines Controls entscheidet über das Verhalten: `data` ändert die Abfrage, `customize` nur
  die Darstellung.
- Typ- und Dataset-Wechsel übernehmen bzw. bereinigen Parameter nach festen Regeln.
- Acht eingebaute Typen mit gemeinsamen Parametern; Pivot und Tabellensummen rechnen Summen im
  Backend.
- Eigene Typen per `registerVizType` in der App (Weg A) oder als eingebauter Typ (Weg B).

## Abgleich mit dem Code

- **Stimmt:** Schnittstelle `VizPlugin`, die acht Typen, Registry mit `markRaw` und Ersetzen bei
  gleichem Namen, ECharts-Module (Bar, Line, Pie, Scatter, Heatmap), `row_limit` 10 000, Farbschemata,
  virtuelles Scrollen ab 500 Zeilen (nur ohne Server-Paginierung), Pie-Schwellen 760/480 px, die fünf
  Hilfetexte, `defaultSize` in `utils/grid.ts`, `defaultTransformContext`, die genannten Testdateien.
- **W-06, ungenau (korrigiert in `fec7d55`):** Weg B, Schritt 1 sagte, ein neuer eingebauter Typ komme zu `VizType` und
  `VIZ_TYPES`. Seit ADR-024 ist `VizType` offen; die eingebauten Namen stehen in `BuiltinVizType`.
  Außerdem nannte der Kommentar im Beispiel die Namensregel `^[a-z][a-z0-9_]*$`, die Backends
  verlangen `^[a-z][a-z0-9_]{0,63}$` (höchstens 64 Zeichen).
- **Hinweis:** Die Unit-Test-Vorlage nutzt eine Hilfsfunktion `fixtureResult`, die es im Repository
  nicht gibt (es gibt `fixtureResults` in `test/browser/helpers.ts`). Als Vorlage gedacht, kein
  eigener Eintrag.

## Betroffene Wiki-Seiten

[Viz-Plugins](../konzepte/viz-plugins.md) (neu geschrieben),
[Widersprüche](../analysen/widersprueche.md)
