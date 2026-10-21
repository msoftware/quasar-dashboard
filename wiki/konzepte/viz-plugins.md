---
typ: konzept
quellen:
  - docs/developer-guide/02-architektur.md (2.4, 2.6)
  - docs/DECISIONS.md (ADR-012, ADR-017, ADR-024)
aktualisiert: 2026-10-21
tags: [frontend, viz, erweiterung]
---

# Viz-Plugins

Jeder Visualisierungstyp (Tabelle, Balken, Linie, Pivot …) ist ein Plugin in einer Registry. So
lassen sich eigene Typen ergänzen, ohne die Bibliothek zu ändern.

## Bestandteile eines Plugins

| Teil             | Aufgabe                                                              | Eigenschaft             |
| ---------------- | -------------------------------------------------------------------- | ----------------------- |
| `controlPanel`   | welche Controls der Chart-Builder zeigt (Tab „Daten“ und „Anpassen“) | deklarativ              |
| `validate`       | ob die Parameter ausführbar sind                                     | rein                    |
| `buildQuery`     | Parameter plus native Filter → `QueryContext`                        | rein, ohne DOM testbar  |
| `transformProps` | Ergebnis plus Parameter → Props für ECharts, `QTable` oder Pivot     | rein                    |
| `component`      | die Vue-Komponente, als `defineAsyncComponent`                       | eigener Chunk (ADR-012) |

Quelle: [Entwicklerhandbuch, Kap. 2](../../docs/developer-guide/02-architektur.md).

## Datenfluss

Daten-Controls ändern die Abfrage und machen die Vorschau „veraltet“, bis neu ausgeführt wird.
Anpassen-Controls wirken nur über `transformProps` und brauchen keinen Request. `QdChartRenderer`
übernimmt Lade-, Fehler- und Leerzustände und misst die Größe.

## Erweiterbarkeit

- `registerVizType` registriert eigene Plugins. `VizType` ist seit ADR-024 offen
  (`BuiltinVizType | string`), eigene Namen brauchen keinen Cast. Erlaubt sind Namen nach
  `^[a-z][a-z0-9_]{0,63}$`.
- ECharts-Module werden nur in `viz/echarts.ts` registriert.

## Darstellungsdetails

ADR-017 sammelt sie: Kategorie-x-Achse für Zeit und Kategorien, natürliche Sortierung der Serien,
Pivot mit einer Abfrage je Gruppierungsstufe (Zwischensummen aus dem Backend), Heatmap mit
normalisierten Farben, HTML-Escaping in Tooltips.

**Offen:** Die acht eingebauten Typen und Kapitel 8 des Entwicklerhandbuchs sind noch nicht eingelesen.

## Siehe auch

- [Dashboard-Bibliothek](../entitaeten/dashboard-bibliothek.md)
- [Native Filter](native-filter.md)
- [Query-Engine](query-engine.md)
