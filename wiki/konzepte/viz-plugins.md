---
typ: konzept
quellen:
  - docs/developer-guide/08-visualisierungen/README.md
  - docs/developer-guide/08-visualisierungen/control-panel.md
  - docs/developer-guide/08-visualisierungen/eingebaute-typen.md
  - docs/developer-guide/08-visualisierungen/eigenen-typ-erstellen.md
  - docs/developer-guide/02-architektur.md (2.4, 2.6)
  - docs/DECISIONS.md (ADR-012, ADR-014, ADR-017, ADR-024)
  - packages/dashboard/src/types/viz.ts
  - packages/dashboard/src/viz
aktualisiert: 2026-10-22
tags: [frontend, viz, erweiterung]
---

# Viz-Plugins

Jeder Visualisierungstyp ist ein **Plugin** in einer Registry: ein Objekt, das seine Einstellungen,
seine Abfragen und seine Darstellung beschreibt. Builder, Renderer, Dashboard und CSV-Export kennen
nur diese Schnittstelle, neue Typen brauchen deshalb keine Änderung an den Komponenten
([Entwicklerhandbuch, Kap. 8](../../docs/developer-guide/08-visualisierungen/README.md)).

## Die Schnittstelle

| Feld               | Aufgabe                                                                       |
| ------------------ | ----------------------------------------------------------------------------- |
| `type`             | eindeutiger Name, steht in `params.viz_type`                                  |
| `labelKey`, `icon` | Name (i18n unter `qd.`) und Material-Icon für Galerie und Listen              |
| `controlPanel`     | deklarative Einstellungen in Abschnitten der Tabs `data` und `customize`      |
| `defaults()`       | Standardwerte **aller** Controls                                              |
| `validate()`       | Fehler je Control; solange es welche gibt, ist „Ausführen“ gesperrt           |
| `buildQuery()`     | Parameter plus native Filter (`extra`) → `QueryObject[]`; rein                |
| `component`        | Vue-Komponente, empfohlen als `defineAsyncComponent` (eigener Chunk, ADR-012) |
| `csvQueryIndex`    | welche Abfrage der CSV-Export nimmt (Standard 0)                              |

`transformProps` ist **keine** Pflicht der Schnittstelle, sondern eine Konvention: die Umrechnung von
Ergebnis zu Darstellung als reine Funktion, testbar ohne DOM. Ordner je Typ: `src/viz/<type>/` mit
`index.ts`, `controlPanel.ts`, `buildQuery.ts`, `transformProps.ts` und `<Type>Chart.vue`.

## Lebenszyklus

```mermaid
flowchart LR
  reg[registerVizType] --> gal[Galerie]
  gal --> init[initialParams<br/>defaults + main_dttm_col]
  init --> cp[Control-Panel] --> params[(params)]
  params --> val[validate]
  params --> bq[buildQuery params, extra] --> api[POST /chart/data]
  api --> comp[component] --> tp[transformProps] --> out[ECharts / QTable / Pivot]
```

- **Tab `data` oder `customize`:** Alles, was `buildQuery` liest, gehört nach `data`. Änderungen dort
  machen die Vorschau „veraltet“ und brauchen eine neue Abfrage; `customize` rechnet sofort über
  `transformProps` neu.
- **Typwechsel** (`transferParams`): übernommen werden die gemeinsamen Controls (nur wenn der alte
  Typ sie anbietet und sie gesetzt sind), alle Metriken und alle Spalten, verteilt auf passende
  Controls des neuen Typs. Wer die Standardnamen (`metrics`, `metric`, `groupby`, `x_axis` …)
  nutzt, spielt gut mit anderen Typen zusammen.
- **Dataset-Wechsel** (`adaptParamsToDataset`): Controls, deren Spalten, Metriken, Filter oder
  Sortierungen im neuen Dataset fehlen, fallen auf den Standardwert zurück; ihre Namen erscheinen
  als Hinweis.
- Die Komponente bekommt `params`, `results` (eine Antwort je Abfrage), `width`, `height` und
  `dataset`. Lade-, Fehler- und Leerzustände übernimmt `QdChartRenderer`.

## Registry

- `registerVizType(plugin)` registriert oder **ersetzt** einen Typ gleichen Namens; so lässt sich ein
  eingebauter Typ anpassen, ohne die Bibliothek zu forken. Eigene Registrierungen gehören hinter die
  Installation der Bibliothek.
- `listVizPlugins()` liefert die Registrierungsreihenfolge, die Galerie zeigt sie so.
- `VizType` ist seit ADR-024 offen (`BuiltinVizType | string`); eigene Namen brauchen keinen Cast.
  Backends akzeptieren Namen nach `^[a-z][a-z0-9_]{0,63}$`.
- Die Bibliothek registriert in ECharts nur Bar, Line, Pie, Scatter und Heatmap samt der üblichen
  Komponenten (nur in `viz/echarts.ts`). Ein eigener Typ mit anderer Serie (z. B. Gauge) registriert
  sie selbst per `use()`.

## Die acht eingebauten Typen

| Typ           | Abfragen                                                                                                        | Besonderheiten                                                                                                                                                         |
| ------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `table`       | aggregiert (`groupby` + `metrics`) oder roh; optional Summenzeile als zweite Abfrage ohne Gruppierung (ADR-014) | Server-Paginierung mit `page_length + 1` Zeilen (ADR-013), virtuelles Scrollen ab 500 Zeilen, bedingte Formatierung                                                    |
| `big_number`  | mit Trend: Zeitreihe nach Zeitspalte und Raster, neueste zuerst; ohne: eine Zahl                                | letzter Wert (Client sortiert aufsteigend), Veränderung ggü. `compare_lag` Perioden, Sparkline                                                                         |
| `bar`, `line` | `columns = [x_axis, series?]`, Series-Limit                                                                     | gemeinsame Logik in `viz/shared/xy.ts`, Stapel und 100 %-Stapel, Serienname „Wert · Metrik“                                                                            |
| `pie`         | eine Dimension, eine Metrik, sortiert; zweite Abfrage mit der Gesamtsumme                                       | Donut, Rose, „Sonstige“ ab Rang N und für abgeschnittene Stücke additiver Metriken; seitliche Legende wandert unter 760 px (mit Beschriftungen) bzw. 480 px nach unten |
| `scatter`     | `columns = [entity, series?]`, Metriken x, y und optional Größe                                                 | Symbolgröße linear, Log-Achsen                                                                                                                                         |
| `heatmap`     | `columns = [x_axis, y_axis]`, eine Metrik                                                                       | Farben aus auf 0..1 normierten Werten (ganz, je Zeile, je Spalte); Achsen nach Rohwert sortiert                                                                        |
| `pivot_table` | eine Abfrage je Gruppierungsstufe: Zellen, Zeilen-, Spalten-, Gesamtsummen, Zwischensummen                      | Summen kommen aus dem Backend und stimmen auch für `AVG`/`COUNT_DISTINCT` (ADR-017); CSV exportiert die Zellen                                                         |

Alle teilen die gemeinsamen Parameter (`adhoc_filters`, Zeitspalte, Zeitbereich, Zeitraster,
`row_limit` mit Standard 10 000, Titel, Farbschema `qdDefault`/`qdPastel`/`qdVivid`/`qdEarth`/`qdMono`,
Zahlen- und Datumsformat, Legende). Native Filter ergänzen die Filter des Charts und **ersetzen**
Zeitspalte, Zeitbereich und Raster (`baseQuery(p, extra)`). Markdown ist kein Viz-Plugin, sondern
eine Kachel im [Dashboard-Layout](dashboard-layout.md).

## Zahlenformate

1. Ein eigenes Spaltenformat (Tabelle: `column_formats`) gewinnt.
2. Sonst ein explizit gewähltes Chart-Format (`number_format` ≠ `SMART_NUMBER`) für alle Metriken.
3. Sonst das Format der gespeicherten Metrik (`d3format`).
4. Sonst `SMART_NUMBER`: volle Zahl in Tabellen, kompakt mit Währung an Achsen.

## Regeln für Plugin-Autoren

- `buildQuery`, `validate` und `transformProps` bleiben rein: keine Seiteneffekte, kein `Date.now()`.
- Native Filter respektieren, also immer über `baseQuery(p, extra)` bzw. eine Nachbildung davon.
- Kategorien nach dem **Rohwert** bilden, nicht nach der formatierten Beschriftung: Ein grobes
  Datumsformat macht sonst aus mehreren Perioden eine
  ([Code-Review 2026-10](../analysen/code-review-2026-10.md)). Hinweise ohne Sperre gehören in
  `warningWhen` des Controls.
- Datenwerte in ECharts-Tooltips mit `escapeHtml()` escapen, weil ECharts Formatter-Ausgabe als HTML
  rendert (ADR-017).
- Keine Texte im Code; Metrik-Namen über `metricDisplayName`, `NULL` als `∅` und ans Ende sortiert,
  Farben abhängig vom Dark Mode.

## Eigener Typ: zwei Wege

| Weg                              | Wann                                            | Grenzen                                                                                         |
| -------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **A.** Plugin in der eigenen App | ein Projekt braucht einen Spezialtyp            | nur öffentliche API; nur eingebaute Control-Typen; keine neuen Aggregate; Standardgröße 6×8     |
| **B.** eingebauter Typ           | der Typ soll allen Nutzern zur Verfügung stehen | interne Helfer nutzbar; Typ, Ordner, ECharts-Modul, `BUILTIN_PLUGINS`, Texte DE/EN, Tests, Doku |

Das Handbuch zeigt beide Wege am Beispiel eines Tachos (Gauge)
([Eigenen Typ erstellen](../../docs/developer-guide/08-visualisierungen/eigenen-typ-erstellen.md)).
Zwei Angaben dort waren ungenau und sind korrigiert, siehe
[Widersprüche, W-06](../analysen/widersprueche.md).

## Siehe auch

- [Dashboard-Bibliothek](../entitaeten/dashboard-bibliothek.md)
- [Native Filter](native-filter.md)
- [Query-Engine](query-engine.md)
- [Quelle: Kap. 8](../quellen/entwicklerhandbuch-visualisierungen.md)
