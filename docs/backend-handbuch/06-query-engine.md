# 6. Query-Engine

Die Query-Engine macht aus einem `QueryObject` und einem Dataset ein SQL-Statement mit gebundenen
Parametern, führt es aus und bringt die Werte in die Form des Vertrags. Sie besteht aus vier
Klassen im Paket `de.jentsch.quasardashboard.query`:

| Klasse          | Aufgabe                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------ |
| `QueryObject`   | Parst und prüft die Struktur des JSON (Typen, Pflichtfelder) → Record                      |
| `QueryCompiler` | Prüft die Abfrage gegen das Dataset (Spalten, Metriken, Operatoren, Werte) und erzeugt SQL |
| `QueryExecutor` | Führt das SQL aus und normalisiert die JDBC-Werte (Zeit, Zahlen)                           |
| `ResultCache`   | Hält Ergebnisse für wiederholte Abfragen                                                   |

**Inhalt**

- [6.1 Grundprinzip](#61-grundprinzip)
- [6.2 Verarbeitungsreihenfolge](#62-verarbeitungsreihenfolge)
- [6.3 Abfragearten](#63-abfragearten)
- [6.4 Spalten und Gruppierung](#64-spalten-und-gruppierung)
- [6.5 Metriken](#65-metriken)
- [6.6 Filter](#66-filter)
- [6.7 Zeit: Bereiche und Raster](#67-zeit-bereiche-und-raster)
- [6.8 Top-N-Serien](#68-top-n-serien)
- [6.9 Sortierung, Limit, Offset](#69-sortierung-limit-offset)
- [6.10 Ergebniswerte](#610-ergebniswerte)
- [6.11 Cache](#611-cache)
- [6.12 Ein vollständiges Beispiel](#612-ein-vollständiges-beispiel)
- [6.13 Sicherheit der SQL-Erzeugung](#613-sicherheit-der-sql-erzeugung)

## 6.1 Grundprinzip

Der Client schickt **nie SQL**, sondern eine semantische Beschreibung: „Summe von `revenue` je
`region`, gefiltert auf `channel IN (…)`, letztes Quartal“. Daraus folgt:

- **Bezeichner** (Tabellen, Spalten) kommen ausschließlich aus den Dataset-Metadaten. Jeder Name aus
  dem Request wird gegen das Dataset geprüft und erst dann in Anführungszeichen ins SQL übernommen.
- **Werte** (Filter, Zeitgrenzen, Suchmuster) werden immer als JDBC-Parameter gebunden.
- **Aggregate** stammen aus einer Whitelist (Ad-hoc) oder aus registrierten Metriken (serverseitig).

Alle Spalten der Abfrage bekommen interne Aliase (`qd_c0`, `qd_m0`, `qd_h0` …). Sortiert wird über
Positionen (`ORDER BY 2 DESC`), damit Spaltennamen mit Sonderzeichen keine Rolle spielen.

## 6.2 Verarbeitungsreihenfolge

Wie in der Referenz-Engine des Mock-Backends:

```mermaid
flowchart LR
  p[Parameter prüfen<br/>row_limit, time_grain] --> m[Metriken auflösen]
  m --> t[1. Zeitfilter<br/>time_range]
  t --> f[2. Filter]
  f --> g[3. Zeitraster]
  g --> a[4. Gruppierung<br/>und Aggregation]
  a --> s[5. Top-N-Serien]
  s --> o[6. Sortierung]
  o --> l[7. Offset und Limit]
```

Fehler in den Schritten bis zur SQL-Erzeugung führen zu 422, bevor die Datenbank etwas sieht.

## 6.3 Abfragearten

| Art             | Auslöser                                   | SQL                                                       |
| --------------- | ------------------------------------------ | --------------------------------------------------------- |
| Aggregiert      | `metrics` ist ein Array (auch leer)        | `SELECT <Spalten>, <Metriken> … GROUP BY <Spalten>`       |
| Rohdaten        | `metrics: null`                            | `SELECT <Spalten> … [ORDER BY] [LIMIT]`                   |
| Samples         | `result_type: "samples"`                   | Rohdaten + `SELECT COUNT(*)` für `rowcount`               |
| Nur SQL         | `result_type: "query"`                     | wie oben, aber nicht ausgeführt                           |
| Konstante Zeile | aggregiert, ohne Spalten und ohne Metriken | kein SQL; eine leere Zeile `{}` (Offset und Limit gelten) |

- **Aggregiert ohne Spalten** (nur Metriken) ergibt genau eine Zeile, z. B. eine Big-Number.
- **Rohdaten ohne Spalten** liefern alle Spalten des Datasets in Registrierungsreihenfolge.
- **Samples mit Metriken** ignorieren Metriken und `columns` und liefern alle Spalten des Datasets.

## 6.4 Spalten und Gruppierung

Jede Spalte in `columns` muss im Dataset existieren (sonst 422 `INVALID_COLUMN_ERROR`). In
aggregierten Abfragen ist sie Gruppierungsschlüssel:

- Textspalten werden mit binärer Kollation gruppiert und sortiert (PostgreSQL: `"region" COLLATE "C"`),
  damit die Reihenfolge der Codepoint-Ordnung der Referenz entspricht (`AMER` < `EMEA` < `emea`).
- Die **erste zeitliche Spalte** wird bei gesetztem `time_grain` auf den Rasterbeginn abgeschnitten
  ([6.7](#67-zeit-bereiche-und-raster)).
- Ein Spaltenname darf nicht zugleich Label einer Metrik sein (422 `INVALID_QUERY_ERROR`), weil beide
  im Ergebnis denselben Schlüssel hätten.

## 6.5 Metriken

**Gespeicherte Metrik** (Name als Text): Der registrierte Ausdruck wird in Klammern übernommen.

```text
"total_revenue"   →   (SUM(revenue)) AS qd_m0
```

**Ad-hoc-Metrik** (`expressionType: "SIMPLE"`):

| `aggregate`      | SQL                                  | Spaltentyp    |
| ---------------- | ------------------------------------ | ------------- |
| `COUNT`          | `COUNT("c")`, ohne Spalte `COUNT(*)` | beliebig      |
| `COUNT_DISTINCT` | `COUNT(DISTINCT "c")`                | beliebig      |
| `SUM`            | `SUM("c")`                           | nur numerisch |
| `AVG`            | `AVG(CAST("c" AS DOUBLE PRECISION))` | nur numerisch |
| `MIN`, `MAX`     | `MIN("c")`, `MAX("c")`               | nur numerisch |

`AVG` rechnet in Gleitkomma, damit der Durchschnitt von Ganzzahlen nicht abgeschnitten wird. Andere
`expressionType`-Werte (etwa `SQL`) lehnt die Engine mit 422 `INVALID_METRIC_ERROR` ab. Freies SQL
vom Client gibt es nicht.

**Regeln:**

- Das Label (bzw. der Name einer gespeicherten Metrik) wird zum Spaltennamen im Ergebnis. Doppelte
  Labels: 422 `DUPLICATE_METRIC_LABEL_ERROR`.
- Metriken, die nur zum **Sortieren** oder für den **Serien-Rang** gebraucht werden und nicht in
  `metrics` stehen, berechnet die Engine als versteckte Spalten (`qd_h0`) mit, gibt sie aber nicht
  zurück.

## 6.6 Filter

Filter werden in dieser Reihenfolge angewendet: zuerst alle `TEMPORAL_RANGE`-Filter, dann die übrigen
in Request-Reihenfolge, alle mit `AND` verknüpft.

| Operator                 | SQL                      | Semantik                                                                                                                     |
| ------------------------ | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `==`, `!=`               | `"c" = ?`, `"c" <> ?`    | Wert in den Spaltentyp umgewandelt; `NULL`-Zeilen fallen bei beiden heraus                                                   |
| `>`, `<`, `>=`, `<=`     | `"c" > ?` …              | Zahlen numerisch, Zeit als Zeitpunkt, Text nach Codepoints (binäre Kollation)                                                |
| `LIKE`, `NOT LIKE`       | `"c" LIKE ? ESCAPE '\'`  | `%` und `_` sind Platzhalter, alle anderen Zeichen wörtlich. Nicht-Text wird zu Text gecastet.                               |
| `ILIKE`, `NOT ILIKE`     | `"c" ILIKE ? ESCAPE '\'` | wie `LIKE`, ohne Rücksicht auf Groß-/Kleinschreibung (Dialekt)                                                               |
| `IN`, `NOT IN`           | `"c" IN (?, ?)`          | `val` Array oder Einzelwert; `null`-Einträge entfallen. Leeres `IN` trifft nichts, leeres `NOT IN` alle Nicht-`NULL`-Zeilen. |
| `IS NULL`, `IS NOT NULL` | `"c" IS NULL`            | `val` wird ignoriert                                                                                                         |
| `IS TRUE`, `IS FALSE`    | `"c" IS TRUE`            | nur boolesche Spalten; auf anderen trifft der Filter nichts                                                                  |
| `TEMPORAL_RANGE`         | `"c" >= ? AND "c" < ?`   | `val` ist ein Zeitbereich ([6.7](#67-zeit-bereiche-und-raster)); nur zeitliche Spalten (sonst 422)                           |

Ein Einzelwert-Operator mit `val: null` trifft nichts (`1=0`). Fehlt `val` ganz oder ist es bei
einem Einzelwert-Operator ein Array oder Objekt, antwortet die Engine mit 422. `IN`/`NOT IN` ohne
`val` ergeben ebenfalls 422.

**Typumwandlung der Werte:**

| Spaltentyp | Akzeptiert                                                                         | Sonst                    |
| ---------- | ---------------------------------------------------------------------------------- | ------------------------ |
| numerisch  | JSON-Zahl, Text mit Zahl (`" 12.5 "`)                                              | 422 `… is not numeric …` |
| zeitlich   | Epoch-Millisekunden (Ganzzahl), ISO-8601-Datum oder -Zeitpunkt (ohne Offset = UTC) | 422 `… is not a date …`  |
| boolesch   | `true`/`false`, `"true"`/`"false"`, `1`/`0`                                        | 422 `… is not boolean …` |
| Text       | jeder Skalar; Zahlen als Text wie in JavaScript (`3` → `"3"`)                      | –                        |

**Filter auf fremde Spalten:** Native Filter eines Dashboards gelten oft für mehrere Datasets. Trägt
ein Filter `isExtra: true` und kennt das Dataset die Spalte nicht, wird er übersprungen und in
`rejected_filters` mit `reason: "not_in_datasource"` gemeldet. Ohne `isExtra` ist eine unbekannte
Spalte ein 422.

## 6.7 Zeit: Bereiche und Raster

### Zeitbereich

`time_range` wirkt auf `granularity`, sonst auf `main_dttm_col` des Datasets. Hat das Dataset keine
Zeitspalte, wird der Bereich nicht angewendet und als `rejected_filters: [{"column": "__time_range",
"reason": "no_temporal_column"}]` gemeldet. Ist die Spalte nicht zeitlich, antwortet die Engine mit 422.

Intervalle sind **halboffen** `[since, until)` und in **UTC**. Einheiten unter einem Tag zählen ab
„jetzt“, alle anderen ab „heute“ (UTC-Mitternacht). Monate, Quartale und Jahre werden am Monatsende
gekappt. Die Grammatik ist identisch mit Frontend und Mock-Backend.

Aufgelöst mit „jetzt“ = `2026-06-30T14:30:00Z` (berechnet mit `TimeRange.parse`):

| Ausdruck                          | `since`           | `until`           |
| --------------------------------- | ----------------- | ----------------- |
| `No filter` (auch leer, `null`)   | offen             | offen             |
| `Last day`                        | 2026-06-29T00:00Z | 2026-06-30T00:00Z |
| `Last week`, `Last 7 days`        | 2026-06-23T00:00Z | 2026-06-30T00:00Z |
| `Last month`                      | 2026-05-30T00:00Z | 2026-06-30T00:00Z |
| `Last quarter`, `Last 3 months`   | 2026-03-30T00:00Z | 2026-06-30T00:00Z |
| `Last year`                       | 2025-06-30T00:00Z | 2026-06-30T00:00Z |
| `Last 24 hours`                   | 2026-06-29T14:30Z | 2026-06-30T14:30Z |
| `Next 2 weeks`                    | 2026-06-30T00:00Z | 2026-07-14T00:00Z |
| `30 days ago : now`               | 2026-05-31T00:00Z | 2026-06-30T14:30Z |
| `1 year ago : 1 month ago`        | 2025-06-30T00:00Z | 2026-05-30T00:00Z |
| `2 hours ago : 30 min later`      | 2026-06-30T12:30Z | 2026-06-30T15:00Z |
| `today : `                        | 2026-06-30T00:00Z | offen             |
| ` : 2025-12-31`                   | offen             | 2025-12-31T00:00Z |
| `2026-01-01 : 2026-04-01`         | 2026-01-01T00:00Z | 2026-04-01T00:00Z |
| `2026-06-01T08:00:00+02:00 : now` | 2026-06-01T06:00Z | 2026-06-30T14:30Z |

`Last month` am 31. März ergibt `[2026-02-28, 2026-03-31)` (Kappung). Einheiten: `s`/`sec`/`second(s)`,
`min`/`minute(s)`, `h`/`hour(s)`, `d`/`day(s)`, `w`/`week(s)`, `month(s)`, `quarter(s)`, `y`/`year(s)`.

Ungültig (422 `INVALID_TIME_RANGE_ERROR`): `yesterday`, ein einzelnes Datum ohne Doppelpunkt
(`2026-01-01`), `Last 0 days`, umgekehrte Grenzen (`2026-05-01 : 2026-04-01`), unbekannte Einheiten.

Weitere Zeitfilter (`TEMPORAL_RANGE`) werden mit dem Zeitbereich **geschnitten**. `from_dttm` und
`to_dttm` im Ergebnis zeigen die engste Grenze. Ein `TEMPORAL_RANGE` mit `No filter` schließt nur
Zeilen ohne Zeitwert aus (`IS NOT NULL`).

### Zeitraster

`time_grain` schneidet die erste zeitliche Spalte in `columns` auf den Beginn ihres Rasters ab (UTC):

| Code    | Raster            | PostgreSQL                                                           | H2                                                       |
| ------- | ----------------- | -------------------------------------------------------------------- | -------------------------------------------------------- |
| `PT1S`  | Sekunde           | `date_trunc('second', CAST(c AS TIMESTAMP))`                         | `DATE_TRUNC('SECOND', CAST(c AS TIMESTAMP))`             |
| `PT1M`  | Minute            | `date_trunc('minute', …)`                                            | `DATE_TRUNC('MINUTE', …)`                                |
| `PT5M`  | 5 Minuten         | `date_bin(INTERVAL '5 minutes', …, TIMESTAMP '2000-01-01 00:00:00')` | `DATEADD(MINUTE, FLOOR(DATEDIFF(MINUTE, …) / 5) * 5, …)` |
| `PT15M` | 15 Minuten        | wie `PT5M` mit `15 minutes`                                          | wie `PT5M` mit 15                                        |
| `PT30M` | 30 Minuten        | wie `PT5M` mit `30 minutes`                                          | wie `PT5M` mit 30                                        |
| `PT1H`  | Stunde            | `date_trunc('hour', …)`                                              | `DATE_TRUNC('HOUR', …)`                                  |
| `P1D`   | Tag               | `date_trunc('day', …)`                                               | `DATE_TRUNC('DAY', …)`                                   |
| `P1W`   | Woche (ab Montag) | `date_trunc('week', …)`                                              | `DATE_TRUNC('ISO_WEEK', …)`                              |
| `P1M`   | Monat             | `date_trunc('month', …)`                                             | `DATE_TRUNC('MONTH', …)`                                 |
| `P3M`   | Quartal           | `date_trunc('quarter', …)`                                           | `DATE_TRUNC('QUARTER', …)`                               |
| `P1Y`   | Jahr              | `date_trunc('year', …)`                                              | `DATE_TRUNC('YEAR', …)`                                  |

Andere Codes: 422 `INVALID_TIME_GRAIN_ERROR`. Steht keine zeitliche Spalte in `columns`, bleibt
`time_grain` wirkungslos.

## 6.8 Top-N-Serien

Bei Zeitreihen mit Serien (z. B. Umsatz je Tag und Produktlinie) begrenzt `series_limit` die Zahl der
Serien: Die **erste Spalte** ist die Achse, alle weiteren bilden die Serie. Gezählt wird der Rang über
**alle Zeilen der Serie** im gefilterten Zeitraum, nach `series_limit_metric` oder der ersten Metrik,
absteigend. Bei Gleichstand gewinnt der kleinere Serienwert.

Umgesetzt als `JOIN` auf eine Unterabfrage der Top-N-Serien. `IS NOT DISTINCT FROM` lässt auch eine
`NULL`-Serie zu:

```sql
SELECT … FROM "public"."sales" qd_t
JOIN (SELECT "product_line" AS qd_s0 FROM "public"."sales" WHERE (…)
      GROUP BY "product_line" ORDER BY (COUNT(*)) DESC NULLS LAST, 1 ASC NULLS LAST LIMIT 2) qd_top
  ON "product_line" IS NOT DISTINCT FROM qd_top.qd_s0
WHERE (…) GROUP BY …
```

Ohne Rangmetrik (keine Metrik und kein `series_limit_metric`) oder mit nur einer Spalte hat
`series_limit` keine Wirkung.

## 6.9 Sortierung, Limit, Offset

**Aggregierte Abfragen:**

1. Jeder `orderby`-Eintrag wird aufgelöst: Spaltenname → diese Spalte; Label einer ausgewählten
   Metrik → diese Metrik; sonst Name einer gespeicherten Metrik oder Metrik-Objekt → versteckte Metrik.
2. Danach folgen alle Gruppierungsspalten aufsteigend als **Tie-Breaker**. Positionen, die schon
   sortieren, entfallen.
3. `NULL` steht immer am Ende (`NULLS LAST`), unabhängig von der Richtung.

Beispiel `orderby: [["total_revenue", false]]` bei `columns: ["region"]`:
`ORDER BY 2 DESC NULLS LAST, 1 ASC NULLS LAST`.

Die Tie-Breaker machen die Reihenfolge **deterministisch**, auch für Paginierung mit `row_offset`. Hier
weicht das Backend bewusst von der Referenz ab, die bei Gleichstand die Reihenfolge des ersten
Auftretens behält (ADR-026).

**Rohdaten:** Sortierbar nur nach Spalten des Datasets (sonst 422 `INVALID_ORDERBY_ERROR`), Texte
binär. Ohne `orderby` ist die Reihenfolge Sache der Datenbank. Wer Rohdaten paginiert, sollte deshalb
immer nach einer eindeutigen Spalte sortieren.

**Limit und Offset:** `row_limit` 0–50 000 (`QueryCompiler.MAX_ROW_LIMIT`, per
`quasar-dashboard.query.max-row-limit` niedriger einstellbar); `null` oder fehlend bedeutet dieses
Maximum, nicht „unbegrenzt“. `row_offset` ≥ 0. Beide werden als `LIMIT n OFFSET m` an das Statement
gehängt, `LIMIT` also immer. Nur die Werteliste einer Spalte (`…/column/{c}/values`) hat ein eigenes
Limit.

**Abfragen je Request:** höchstens 100 `queries` (`query.max-queries-per-request`), sonst 400.

## 6.10 Ergebniswerte

`QueryExecutor` liest jede Spalte unabhängig von der Zeitzone der JVM und bildet sie auf JSON ab:

| JDBC-Wert                                     | JSON                                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------------------- |
| `TIMESTAMP`                                   | Epoch-ms, Wandzeit als UTC gelesen                                                    |
| `TIMESTAMPTZ` / `TIMESTAMP WITH TIME ZONE`    | Epoch-ms des Zeitpunkts                                                               |
| `DATE`                                        | Epoch-ms von Mitternacht UTC                                                          |
| `SMALLINT`, `INTEGER`, `BIGINT`               | Ganzzahl                                                                              |
| `NUMERIC`/`DECIMAL` ganzzahlig (≤ 18 Stellen) | Ganzzahl (`660.00` → `660`)                                                           |
| `NUMERIC`/`DECIMAL`, `DOUBLE`, `REAL`         | Zahl, gerundet auf 15 signifikante Stellen; ganzzahlige Werte unter 2^53 als Ganzzahl |
| `NaN`, `±Infinity`                            | `null`                                                                                |
| `BOOLEAN`                                     | `true`/`false`                                                                        |
| `VARCHAR`, `TEXT`, `CLOB`                     | Text                                                                                  |

Die Rundung auf 15 Stellen entfernt Gleitkomma-Rauschen von Summen und Durchschnitten
(`0.30000000000000004` → `0.3`) und entspricht der Referenz-Engine.

`query` enthält das SQL mit eingesetzten Werten (`Sql.display()`): Texte in Hochkommas mit
verdoppelten `'`, Zeitwerte als `'2026-03-30 00:00:00'`. Dieser Text dient nur der Anzeige im
Frontend („Query“-Tab) und wird nie ausgeführt.

## 6.11 Cache

Siehe [Konfiguration, 4.7](04-konfiguration.md#47-cache). Der Schlüssel ist
`datasetId|resultType|<QueryObject als JSON>|from|to`. Zwei Abfragen, die sich nur in der
Reihenfolge der JSON-Felder unterscheiden, sind verschiedene Einträge. Das Frontend erzeugt
QueryObjects deterministisch, in der Praxis trifft der Cache also. Ergebnisse mit mehr als
`cache.max-rows-per-entry` Zeilen (Standard 10 000) landen nicht im Cache.

## 6.12 Ein vollständiges Beispiel

Abgefragt wird die Anzahl der Bestellungen je Monat und Produktlinie im Mai und Juni 2026, nur für
die zwei Produktlinien mit den meisten Bestellungen. Mit `result_type: "query"` liefert der
Demo-Server (H2) nur das SQL:

```json
{
  "datasource": { "id": 1, "type": "table" },
  "queries": [
    {
      "columns": ["order_date", "product_line"],
      "metrics": ["count"],
      "time_range": "2026-05-01 : 2026-07-01",
      "time_grain": "P1M",
      "series_limit": 2
    }
  ],
  "result_format": "json",
  "result_type": "query"
}
```

```sql
SELECT DATE_TRUNC('MONTH', CAST("order_date" AS TIMESTAMP)) AS qd_c0,  -- 3. Zeitraster
       "product_line" AS qd_c1,
       (COUNT(*)) AS qd_m0                                              -- gespeicherte Metrik "count"
FROM "public"."sales" qd_t
JOIN (SELECT "product_line" AS qd_s0 FROM "public"."sales"              -- 5. Top-2-Serien
      WHERE ("order_date" >= '2026-05-01 00:00:00' AND "order_date" < '2026-07-01 00:00:00')
      GROUP BY "product_line"
      ORDER BY (COUNT(*)) DESC NULLS LAST, 1 ASC NULLS LAST LIMIT 2) qd_top
  ON "product_line" IS NOT DISTINCT FROM qd_top.qd_s0
WHERE ("order_date" >= '2026-05-01 00:00:00' AND "order_date" < '2026-07-01 00:00:00')  -- 1. Zeitfilter
GROUP BY DATE_TRUNC('MONTH', CAST("order_date" AS TIMESTAMP)), "product_line"           -- 4. Gruppierung
ORDER BY 1 ASC NULLS LAST, 2 ASC NULLS LAST                                             -- 6. Sortierung
```

(Formatiert und kommentiert; die API liefert das SQL in einer Zeile.) Auf PostgreSQL steht statt
`DATE_TRUNC('MONTH', …)` `date_trunc('month', …)` und bei Textspalten `COLLATE "C"`.

## 6.13 Sicherheit der SQL-Erzeugung

| Angriffsfläche             | Schutz                                                                                                               |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Spalten- und Tabellennamen | Nur Namen aus den Metadaten, vorher gegen das Dataset geprüft; gequotet mit verdoppelten `"`                         |
| Filterwerte, Zeitgrenzen   | Immer gebundene Parameter                                                                                            |
| `LIKE`-Muster              | Parameter; der Escape-Charakter wird maskiert, Suchtexte (`search`, `ct`) maskieren auch `%`/`_`                     |
| Aggregate                  | Whitelist (`COUNT` … `MAX`), `expressionType` nur `SIMPLE`                                                           |
| Gespeicherte Metriken      | SQL aus der Registrierung der Anwendung, nie aus dem Request                                                         |
| Datenmenge                 | `row_limit` ≤ 50 000 (auch ohne Angabe), höchstens 100 Abfragen je Request                                           |
| Laufzeit                   | `query.timeout` je Anweisung (`Statement.setQueryTimeout`, auch für Wertelisten), danach 504 `BACKEND_TIMEOUT_ERROR` |
| Fehlermeldungen            | Datenbankmeldungen nur im Log, die Antwort nennt eine Referenz (`expose-database-errors`)                            |
| CSV-Export                 | Textzellen mit `=`, `+`, `-`, `@`, Tab, CR am Anfang bekommen ein `'` (Formel-Injektion)                             |
| Angezeigtes SQL            | Nur Text für die Oberfläche, wird nie ausgeführt                                                                     |

Die verbleibende Verantwortung der Anwendung: Metrik-Ausdrücke reviewen und den Analysezugriff mit
einem lesenden Datenbankbenutzer auf freigegebene Tabellen beschränken
([Best Practices](10-best-practices.md#101-sicherheit)).
