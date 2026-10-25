# Eingebaute Visualisierungstypen

Alle Typen teilen die **gemeinsamen Parameter** (`CommonParams`):

| Parameter                         | Typ                                    | Standard                         | Bedeutung                                                                     |
| --------------------------------- | -------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------- |
| `adhoc_filters`                   | `QueryFilter[]`                        | `[]`                             | Filter des Charts (UND)                                                       |
| `granularity_sqla`                | `string \| null`                       | `main_dttm_col` des Datasets     | Zeitspalte, auf die `time_range` wirkt                                        |
| `time_range`                      | `string`                               | `'No filter'`                    | Zeitbereichs-Ausdruck                                                         |
| `time_grain_sqla`                 | `TimeGrain \| null`                    | `null`                           | Körnung zeitlicher Gruppierung                                                |
| `row_limit`                       | `number`                               | `10000` (bzw. `defaultRowLimit`) | max. Zeilen                                                                   |
| `show_title`                      | `boolean`                              | `true`                           | Name über dem Chart (`QdChartRenderer`), im Dashboard in der Kachel-Kopfzeile |
| `color_scheme`                    | `ColorSchemeId`                        | `qdDefault`                      | Palette (`qdDefault`, `qdPastel`, `qdVivid`, `qdEarth`, `qdMono`)             |
| `number_format`                   | `string`                               | `SMART_NUMBER`                   | Zahlenformat                                                                  |
| `date_format`                     | `string`                               | `smart_date`                     | Datumsformat                                                                  |
| `show_legend` / `legend_position` | `boolean` / `top\|bottom\|left\|right` | `true` / `top`                   | Legende                                                                       |

Die Abschnitte „Zeit“ (`granularity_sqla`, ggf. `time_grain_sqla`, `time_range`) und „Filter“
(`adhoc_filters`) sind bei allen Typen gleich. Gemeinsam ist auch die Query-Basis
`baseQuery(p, extra)`: Native Filter (`extra`) ergänzen die Filter des Charts und **überschreiben**
Zeitspalte, Zeitbereich und Körnung.

---

## Tabelle (`table`)

**Daten:** `query_mode` (`aggregate` | `raw`); aggregiert `groupby` + `metrics`, roh `all_columns`;
außerdem `orderby`, `row_limit`, `server_pagination`.
**Anpassen:** `page_length`, `column_width`, `show_totals`, `column_formats`,
`conditional_formatting`, Erscheinung ohne Legende.

**Query-Bildung**

| Modus                       | Query                                                                                                            |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| aggregiert                  | `columns = groupby`, `metrics`, `orderby`, `row_limit`                                                           |
| roh                         | `columns = all_columns`, `metrics = null`, `orderby` nur über vorhandene Spalten                                 |
| Summenzeile (`show_totals`) | **zweite Query** `columns: []`, gleiche Metriken, `row_limit: 1`: Summen stimmen auch für `AVG`/`COUNT_DISTINCT` |
| Server-Paginierung          | `row_limit = page_length + 1`, `row_offset`: eine Zeile mehr zeigt an, dass es eine weitere Seite gibt           |

**Darstellung:** `QTable` mit clientseitiger Sortierung (ohne Server-Paginierung), virtuellem Scrollen ab
500 Zeilen und bedingter Formatierung (`>`, `<`, `>=`, `<=`, `==` → Hintergrundfarbe mit
automatischer Textfarbe). Metrik-Spalten sind rechtsbündig und zeigen den Anzeigenamen gespeicherter
Metriken.

**Server-Paginierung im Detail** (`TableChart.vue`):

- Jeder Seitenwechsel bricht die noch laufende Anfrage ab; nur die zuletzt angeforderte Seite wird
  angezeigt.
- Ein Fehler erscheint als Meldung; die bisherige Seite bleibt stehen.
- Ein Refresh mit unveränderter Query (Auto-Refresh, „Jetzt aktualisieren“) lädt die aktuelle Seite
  neu (`force`). Gibt es sie nicht mehr, geht es auf Seite 1. Eine geänderte Query oder
  Seitengröße beginnt immer auf Seite 1.

**Validierung:** aggregiert ≥ 1 Metrik, eindeutige Labels; roh ≥ 1 Spalte.

---

## Big Number (`big_number`)

**Daten:** `metric` (genau eine), `show_trend`, `granularity_sqla`, `time_grain_sqla` (Standard
`P1D`), `time_range`, `compare_lag` (Standard 1).
**Anpassen:** `subheader`, `show_sparkline`, `increase_is_good`, `number_format`, `color_scheme`.

**Query-Bildung**

- Mit Trend: `columns = [granularity]`, `time_grain`, `orderby = [[granularity, false]]`,
  `is_timeseries: true`. Die neuesten Perioden kommen zuerst, damit `row_limit` die ältesten
  abschneidet; `transformProps` sortiert die Punkte wieder aufsteigend.
- Ohne Trend: `columns = []`, `row_limit: 1`, also eine einzelne Zahl.

**Darstellung:**

- Große Zahl = letzter Wert. Die Schriftgröße passt sich der Breite an.
- Veränderung in % gegenüber dem Wert `compare_lag` Perioden davor („ggü. Vorperiode“).
- Farbe nach Richtung und `increase_is_good` (positiv/negativ/neutral).
- Sparkline als ECharts-Linie.

**Validierung:** Metrik Pflicht; mit Trend Zeitspalte (zeitlich), Körnung und `compare_lag ≥ 1`.

---

## Balken (`bar`) und Linie (`line`)

Beide basieren auf `viz/shared/xy.ts`.

**Daten:** `x_axis` (Pflicht), `metrics` (≥ 1), `series` (optional), `orderby`, `series_limit` +
`series_limit_metric` (Top-N-Serien), `row_limit`.
**Anpassen (gemeinsam):** `x_axis_title`, `y_axis_title`, `zoom` (Data-Zoom-Slider), Erscheinung.

| Balken                             | Linie                             |
| ---------------------------------- | --------------------------------- |
| `orientation`: vertikal/horizontal | `series_type`: line/smooth/step   |
| `stack`: none/stack/expand (100 %) | `area`: Fläche füllen             |
| `show_value`: Werte an den Balken  | `stack`: none/stack/expand        |
|                                    | `markers`: Punkte                 |
|                                    | `null_handling`: gap/zero/connect |

**Query-Bildung:** `columns = [x_axis, series?]`, `metrics`, `orderby`.

- Ist `x_axis` die Zeitspalte (`granularity`), wird nach `x_axis` aufsteigend sortiert und
  `is_timeseries: true` gesetzt.
- `series_limit` begrenzt auf die Top-N-Serien nach `series_limit_metric`.

**Darstellung:** `pivotXY()` formt die Zeilen clientseitig in Kategorien × Serien um.

- **Kategorien** werden nach dem **Rohwert** gebildet, nicht nach der Beschriftung. Zeigt ein
  Datumsformat mehrere Perioden gleich an (`%b %Y` bei Tagen), bleiben es getrennte Balken mit
  derselben Beschriftung. Der Builder warnt in diesem Fall am Control `date_format`
  (`dateFormatTooCoarse`).
- **Serien-Namen:**
  - eine Metrik ohne Serie: Anzeigename der Metrik
  - mit Serie: Serienwert
  - mehrere Metriken mit Serie: „Wert · Metrik“
- **Reihenfolge:** Serienwerte natürlich sortiert, `∅` zuletzt, Metriken in konfigurierter
  Reihenfolge.
- **Lücken:** fehlende Kombinationen werden `null`.
- **100 %-Stapel:** `expandSeries()` normiert je Kategorie.
- **Formate:** Tooltips und Wertebeschriftungen im Format der jeweiligen Metrik, die Achse im
  gemeinsamen Format (kompakt).

---

## Torte / Donut (`pie`)

**Daten:** `groupby` (eine Dimension), `metric` (genau eine), `sort_desc`, `row_limit` (Standard 25).
**Anpassen:** `donut` + `inner_radius`, `label_type` (name/value/percent/name_value/name_percent/none),
`rose_type`, `others_threshold` (ab Rang N zu „Sonstige“ zusammenfassen), Legende (Standard rechts).

**Query-Bildung:** `columns = [groupby]`, `metrics = [metric]`, `orderby = [[metric, !sort_desc]]`;
**zweite Query** `columns: []`, `row_limit: 1` für die Gesamtsumme.

**Darstellung:** Schneidet `row_limit` Stücke ab und ist die Metrik additiv (`SUM`, `COUNT`;
gespeicherte Metriken mit genau einem solchen Aufruf, `isAdditiveMetric`), kommt der Rest bis zur
Gesamtsumme in „Sonstige“. Prozente beziehen sich dann auf das Ganze, sonst auf die Summe der
angezeigten Werte. Beschriftungen brechen bei
Platzmangel um, überlappende werden ausgeblendet. Ist der Chart schmaler als 760 px (mit
Beschriftungen) bzw. 480 px (ohne), wandert eine seitliche Legende nach unten.

---

## Streudiagramm (`scatter`)

**Daten:** `x_metric`, `y_metric` (Pflicht, unterschiedliche Labels), `entity` (Dimension je Punkt),
`size_metric` (optional), `series` (optional, Farbe), `row_limit`.
**Anpassen:** `log_x`, `log_y`, `min_symbol_size`, `max_symbol_size`, Achsentitel.

**Query-Bildung:** `columns = [entity, series?]`, `metrics = [x, y, size?]`.

**Darstellung:** ein Punkt je Entität. Symbolgröße linear zwischen min/max nach `size_metric`; ohne
Größenmetrik einheitlich. Achsen tragen Anzeigenamen und Formate der Metriken; Tooltips sind HTML-
escaped.

---

## Heatmap (`heatmap`)

**Daten:** `x_axis`, `y_axis` (Dimensionen), `metric`, `row_limit`.
**Anpassen:** `linear_color_scheme` (`blues`, `greens`, `reds`, `viridis`, `oranges`),
`normalize_across` (`heatmap` | `x` | `y`), `show_values`, Format, Legende (visualMap).

**Query-Bildung:** `columns = [x_axis, y_axis]`, `metrics = [metric]`.

**Darstellung:** Achsen nach Rohwert gebildet und sortiert (Zahlen numerisch, Text natürlich, `∅`
zuletzt; `compareRawValues`). Farben aus dem auf 0..1 normierten Wert – über die ganze Heatmap, je Zeile (`x`) oder
je Spalte (`y`). Beschriftungen und Tooltips zeigen Rohwerte. Die Farbskala zeigt bei
gemeinsamer Normierung Minimum und Maximum, sonst „niedrig/hoch“.

---

## Pivot-Tabelle (`pivot_table`)

**Daten:** `groupbyRows` (≥ 1), `groupbyColumns` (0..n, ohne Überschneidung mit den Zeilen),
`metrics` (≥ 1), `metrics_layout` (`COLUMNS` | `ROWS`), `row_limit`.
**Anpassen:** `row_totals`, `col_totals`, `row_subtotals`, `col_subtotals`, `heatmap_cells`,
Formate.

**Query-Bildung – mehrere Queries:** Summen werden **im Backend** berechnet, damit sie auch für
nicht-additive Metriken (`AVG`, `COUNT_DISTINCT`) stimmen. `pivotGroupings()` erzeugt:

| Query   | Gruppierung                                                  |
| ------- | ------------------------------------------------------------ |
| Q0      | Zeilen ∪ Spalten (Zellen)                                    |
| Q1      | nur Zeilen (Zeilensummen)                                    |
| Q2      | nur Spalten (Spaltensummen)                                  |
| Q3      | keine (Gesamtsumme)                                          |
| weitere | Präfixe für Zwischensummen (`row_subtotals`/`col_subtotals`) |

**Darstellung:** eigene Komponente `PivotTable.vue` auf `QMarkupTable` mit mehrstufigen Kopfzeilen.

- Wiederholte Zeilenbeschriftungen werden visuell zusammengefasst.
- `heatmap_cells` färbt Zellen je Metrik.
- Die reine Umformung liegt in `utils/pivot.ts` (`buildPivot`).

`csvQueryIndex: 0` exportiert die Zellen-Query.

---

## Markdown

Markdown ist **kein** Viz-Plugin, sondern ein Dashboard-Element (`type: 'markdown'` in
`position_json.items`). In der Galerie erscheint es deaktiviert. Siehe
[Dashboards › Markdown-Items](../04-komponenten/dashboards.md#markdown-items).
