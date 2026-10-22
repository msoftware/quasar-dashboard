---
typ: konzept
quellen:
  - docs/backend-handbuch/13-implementierungsdetails.md (13.3, 13.4)
  - docs/DECISIONS.md (ADR-008, ADR-026)
  - docs/developer-guide/11-backend-anbindung.md
  - docs/backend-handbuch/01-ueberblick.md
  - docs/backend-handbuch/06-query-engine.md
  - docs/backend-handbuch/14-architekturentscheidungen.md (BE-03, BE-07 … BE-12)
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/query/QueryCompiler.java
  - packages/mock-backend/src/engine/aggregate.ts
aktualisiert: 2026-10-22
tags: [query-engine, backend, mock-backend]
---

# Query-Engine

Übersetzt eine semantische Abfrage (`QueryObject`) in Ergebniszeilen. Der Client schickt nie SQL,
nur Spalten, Metriken, Filter, Zeitbereich und Sortierung. Es gibt zwei Implementierungen: die
Referenz in TypeScript im [Mock-Backend](../entitaeten/mock-backend.md) und die SQL-Variante im
[Spring-Boot-Backend](../entitaeten/spring-boot-backend.md).

## Ablauf

Ein `QueryContext` enthält ein Dataset, `result_type` (`full`, `samples`, `query`),
`result_format` (`json`, `csv`) und eine Liste von `QueryObject`s. Jedes wird einzeln übersetzt
und ausgeführt.

```mermaid
flowchart LR
  qo[QueryObject] --> tf[Zeitfilter]
  tf --> f[Filter, 17 Operatoren]
  f --> tg[Zeitraster]
  tg --> gb[GROUP BY]
  gb --> sl[Series-Limit<br/>Top-N-JOIN]
  sl --> ob[ORDER BY<br/>NULLS LAST]
  ob --> lo[LIMIT / OFFSET]
```

Im Java-Backend wird daraus **ein** parametrisiertes SQL-Statement
([ADR-026](../../docs/DECISIONS.md)).

## Verarbeitung je Abfrage

Nach [Entwicklerhandbuch, Kap. 11](../../docs/developer-guide/11-backend-anbindung.md), gilt für
beide Implementierungen:

1. **Zeitfilter:** Ist `time_range` nicht `No filter`, wird auf `granularity` (sonst die
   `main_dttm_col` des Datasets) mit `[since, until)` gefiltert. Hat das Dataset keine zeitliche
   Spalte, landet ein Eintrag mit Grund `no_temporal_column` in `rejected_filters`.
2. **Filter**, UND-verknüpft, 17 Operatoren:

   | Gruppe         | Operatoren                                                     |
   | -------------- | -------------------------------------------------------------- |
   | Vergleich      | `==`, `!=`, `>`, `<`, `>=`, `<=`                               |
   | Mengen         | `IN`, `NOT IN`                                                 |
   | Muster         | `LIKE`, `NOT LIKE` (`%`, `_`), `ILIKE`, `NOT ILIKE`            |
   | NULL, Boolesch | `IS NULL`, `IS NOT NULL`, `IS TRUE`, `IS FALSE`                |
   | Zeit           | `TEMPORAL_RANGE` (Wert ist ein [Zeitbereich](zeitbereiche.md)) |

   Unbekannte Operatoren oder Spalten ergeben 422.

3. **Zeitraster:** `time_grain` (`PT1S` … `P1Y`) schneidet die erste zeitliche Spalte in `columns`
   auf den Periodenbeginn in UTC ab; Wochen beginnen montags.
4. **Aggregation** mit SQL-NULL-Semantik: `COUNT(*)` zählt Zeilen, `COUNT(col)` Nicht-NULL-Werte,
   `SUM`/`AVG`/`MIN`/`MAX` nur über numerische Spalten (sonst 422), leere Menge → `null`. Ohne
   `columns` entsteht eine Gesamtzeile, `metrics: null` liefert Rohzeilen.
5. **Series-Limit:** nur die Top-N-Serien; die Rangmetrik wird über alle Zeilen einer Serie
   berechnet, nicht als Summe der Einzelwerte.
6. **Sortierung** nach Spalten, Metrik-Labels oder Metrik-Objekten, `NULL` zuletzt.
7. **Paginierung:** `row_offset`, dann `row_limit` (0 … 50 000). Fehlt `row_limit` oder ist es
   `null`, gilt das Maximum; das SQL trägt also immer ein `LIMIT`. Nur die Werteliste einer Spalte
   hat ein eigenes Limit. Ein Request trägt höchstens 100 Abfragen (BE-24, [Code-Review 2026-10](../analysen/code-review-2026-10.md)).

### Metriken

- Ein **String** ist der `metric_name` einer gespeicherten Metrik. Ihr `expression` wertet der
  Server aus; der Client sendet nie SQL.
- Ein **Objekt** ist eine Ad-hoc-Metrik `SIMPLE` mit `aggregate` (`COUNT`, `COUNT_DISTINCT`, `SUM`,
  `AVG`, `MIN`, `MAX`) und `column` (`null` nur für `COUNT(*)`).
- Die Ergebnisspalte heißt wie das Label (`metric_name` bzw. `label`); Labels sind je Abfrage
  eindeutig.

### Antwort

```json
{
  "colnames": ["order_date", "region", "SUM(revenue)"],
  "coltypes": [2, 1, 0],
  "rowcount": 24,
  "data": [{ "order_date": 1735689600000, "region": "EMEA", "SUM(revenue)": 182340.5 }],
  "applied_filters": [{ "column": "region" }],
  "rejected_filters": [],
  "from_dttm": 1704067200000,
  "to_dttm": 1735689600000,
  "query": "SELECT …",
  "is_cached": false,
  "queried_dttm": "…"
}
```

- `coltypes`: `0` numerisch, `1` Text, `2` zeitlich, `3` boolesch; Metriken sind `0`.
- Eine Antwort je `QueryObject`, in derselben Reihenfolge. Pivot-Tabellen schicken vier und mehr.
- `result_type`: `full` liefert aggregierte Daten mit `rowcount` = gelieferte Zeilen; `samples`
  Rohzeilen (Metriken ignoriert) mit `rowcount` = Gesamtzahl vor der Paginierung; `query` nur das
  SQL mit `data: []`.
- **CSV** (`result_format: "csv"`): RFC 4180 mit Komma und CRLF, Kopfzeile aus `colnames`, Zeiten als
  ISO-8601, bei mehreren Abfragen nur die erste. Das UTF-8-BOM setzt der Client.

## SQL-Übersetzung im Java-Backend

Details in [Backend-Handbuch, Kap. 6](../../docs/backend-handbuch/06-query-engine.md). Vier Klassen im Paket `query`:
`QueryObject` (Struktur), `QueryCompiler` (Prüfung gegen das Dataset, SQL), `QueryExecutor`
(Ausführung, Wertabbildung), `ResultCache`.

### Validierung in zwei Stufen

| Stufe    | Wo                                                                                    | Fehler | Verhalten                             |
| -------- | ------------------------------------------------------------------------------------- | ------ | ------------------------------------- |
| Umschlag | `ChartDataService.validate` (`datasource`, `queries`, `result_format`, `result_type`) | 400    | sammelt alle Feldfehler, wirft einmal |
| Abfrage  | `QueryObject.parse`, `QueryCompiler.compile`                                          | 422    | bricht beim ersten Fehler ab          |

Auch strukturelle Fehler in einem `QueryObject` (`"columns" must be an array`) ergeben 422, wie in
der Referenz ([Kap. 13.3](../../docs/backend-handbuch/13-implementierungsdetails.md)).

### Grundprinzip

- **Bezeichner** kommen nur aus den Dataset-Metadaten, werden vorher geprüft und gequotet.
- **Werte** (Filter, Zeitgrenzen, Suchmuster) sind immer gebundene Parameter.
- **Aggregate** stammen aus einer Whitelist oder aus registrierten Metriken.
- Interne Aliase: `qd_c0` (Spalten), `qd_m0` (Metriken), `qd_h0` (versteckte Metriken), `qd_s0` und
  `qd_top` (Top-N-Unterabfrage). Sortiert wird über Positionen (`ORDER BY 2 DESC`).
- Fehler bis zur SQL-Erzeugung ergeben 422, bevor die Datenbank etwas sieht.

### Innenleben

- `QueryCompiler.compile` erzeugt je Aufruf eine Instanz mit `dataset`, `dialect` und `now`, ohne
  weiteren Zustand.
- Der **`Where`-Sammler** hält die Bedingungen, die angewendeten Filter, die abgelehnten Filter
  (`no_temporal_column`, `not_in_datasource`) und die Schnittmenge der Zeitgrenzen für
  `from_dttm`/`to_dttm`. Reihenfolge: Zeitbereich der Abfrage, `TEMPORAL_RANGE`-Filter, übrige
  Filter.
- Unmögliche Bedingungen werden `1=0` (`IN []`, `IS TRUE` auf Nicht-Boolean, Vergleich mit `null`),
  `NOT IN []` wird `IS NOT NULL`; das SQL bleibt immer gültig.
- **Ergebnisnamen** entstehen nicht im SQL, sondern aus der `Output`-Liste von `CompiledQuery` (Name,
  `type_generic`, versteckt ja/nein). Metrik-Labels dürfen dadurch beliebige Zeichen enthalten.
- Die Top-N-Unterabfrage nutzt dieselben `WHERE`-Bedingungen; ihre Parameter erscheinen deshalb
  zweimal.

### Abfragearten

| Art             | Auslöser                                   | SQL                                                                     |
| --------------- | ------------------------------------------ | ----------------------------------------------------------------------- |
| Aggregiert      | `metrics` ist ein Array (auch leer)        | `SELECT … GROUP BY <Spalten>`                                           |
| Rohdaten        | `metrics: null`                            | `SELECT <Spalten>`, ohne Spalten alle des Datasets                      |
| Samples         | `result_type: "samples"`                   | Rohdaten plus `SELECT COUNT(*)`; mit Metriken alle Spalten des Datasets |
| Nur SQL         | `result_type: "query"`                     | wird erzeugt, nicht ausgeführt                                          |
| Konstante Zeile | aggregiert, ohne Spalten und ohne Metriken | kein SQL, eine leere Zeile `{}`                                         |

### Filter in SQL

| Operator                  | SQL                     | Besonderheit                                                                                   |
| ------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------- |
| `==`, `!=`                | `"c" = ?`, `"c" <> ?`   | `NULL`-Zeilen fallen bei beiden heraus                                                         |
| `>`, `<`, `>=`, `<=`      | `"c" > ?` …             | Text binär (PostgreSQL `COLLATE "C"`)                                                          |
| `LIKE`, `ILIKE` (+ `NOT`) | `"c" LIKE ? ESCAPE '\'` | `%` und `_` sind Platzhalter, Nicht-Text wird zu Text gecastet                                 |
| `IN`, `NOT IN`            | `"c" IN (?, ?)`         | `null`-Einträge entfallen; leeres `IN` trifft nichts, leeres `NOT IN` alle Nicht-`NULL`-Zeilen |
| `IS TRUE`, `IS FALSE`     | `"c" IS TRUE`           | auf nicht-booleschen Spalten trifft der Filter nichts (`1=0`)                                  |
| `TEMPORAL_RANGE`          | `"c" >= ? AND "c" < ?`  | mit dem Zeitbereich geschnitten; `No filter` ergibt `IS NOT NULL`                              |

`TEMPORAL_RANGE`-Filter laufen vor den übrigen. Ein Einzelwert-Operator mit `val: null` trifft nichts;
fehlt `val` oder ist es ein Array oder Objekt, gibt es 422. Werte werden in den Spaltentyp
umgewandelt: Zahlen auch aus Text (`" 12.5 "`), Zeiten aus Epoch-Millisekunden oder ISO-8601,
Boolesch aus `true`/`false`, `"true"`/`"false"` und `1`/`0`; sonst 422.

### Zeitraster je Dialekt

| Raster            | PostgreSQL                                                           | H2                                                         |
| ----------------- | -------------------------------------------------------------------- | ---------------------------------------------------------- |
| Sekunde … Jahr    | `date_trunc('<einheit>', CAST(c AS TIMESTAMP))`                      | `DATE_TRUNC('<EINHEIT>', CAST(c AS TIMESTAMP))`            |
| Woche (ab Montag) | `date_trunc('week', …)`                                              | `DATE_TRUNC('ISO_WEEK', …)`                                |
| 5, 15, 30 Minuten | `date_bin(INTERVAL 'n minutes', …, TIMESTAMP '2000-01-01 00:00:00')` | `DATEADD(MINUTE, … FLOOR(DATEDIFF(MINUTE, …) / n) * n, …)` |

### Top-N-Serien und Sortierung

- Das Series-Limit wird ein `JOIN` auf die Unterabfrage `qd_top` mit den Top-N-Serien;
  `IS NOT DISTINCT FROM` lässt auch eine `NULL`-Serie zu. Bei gleichem Rang gewinnt der kleinere
  Serienwert (`ORDER BY <rang> DESC, 1 ASC`), `NULL` zuletzt. Die Referenz macht es seit Commit
  `ca4446d` genauso ([Bekannte Probleme, P-04](../analysen/bekannte-probleme.md)).
- Aggregierte Abfragen: erst die `orderby`-Einträge, dann alle Gruppierungsspalten aufsteigend als
  Tie-Breaker, immer `NULLS LAST`. Rohdaten nur nach Dataset-Spalten (sonst 422
  `INVALID_ORDERBY_ERROR`); ohne `orderby` entscheidet die Datenbank.

### Ergebniswerte

`TIMESTAMP` gilt als Wandzeit in UTC, `TIMESTAMPTZ` als Zeitpunkt, `DATE` als Mitternacht UTC, alle
als Epoch-Millisekunden. Ganzzahlige `NUMERIC`-Werte bis 18 Stellen werden Ganzzahlen, andere Zahlen
auf 15 signifikante Stellen gerundet (ganzzahlige unter 2^53 als Ganzzahl), `NaN` und `±Infinity`
werden `null`, `CLOB` wird Text. `query` ist das SQL mit eingesetzten Werten (`Sql.display()`), nur
zur Anzeige.

### Sicherheit

Namen nur aus Metadaten, Werte immer gebunden, Suchtexte maskieren `%` und `_`, Aggregate per
Whitelist, `expressionType` nur `SIMPLE`, gespeicherte Metriken nur aus der Registrierung,
`row_limit` höchstens 50 000 (auch ohne Angabe), höchstens 100 Abfragen je Request, Zeitlimit je
Anweisung (`query.timeout`, 504 `BACKEND_TIMEOUT_ERROR`), Datenbankmeldungen nur im Log, CSV-Zellen
gegen Formel-Injektion geschützt ([Kap. 6.13](../../docs/backend-handbuch/06-query-engine.md)). Die
Host-Anwendung bleibt verantwortlich für das Review der Metrik-Ausdrücke und einen lesenden
Datenbankbenutzer.

## Festgelegte Semantik (ADR-008)

- Series-Limit: Serienspalten sind `columns[1:]` (die erste ist die x-Achse), Rang nach
  `series_limit_metric` oder der ersten Metrik, absteigend.
- Ohne `orderby` wird nach den Gruppenschlüsseln aufsteigend sortiert, `NULL` immer zuletzt.
  Sortiert man nach einer nicht ausgewählten Metrik, wird sie versteckt berechnet.
- Extra-Filter (`isExtra: true`) auf fehlenden Spalten landen in `rejected_filters` mit Grund
  `not_in_datasource`, statt 422 auszulösen.
- `result_type: 'query'` liefert nur das SQL, `'samples'` Rohzeilen mit Gesamtzahl.

## Unterschiede Java ↔ Referenz

| Thema                 | Referenz (TypeScript)      | Java-Backend                                             |
| --------------------- | -------------------------- | -------------------------------------------------------- |
| Auswertung            | im Speicher                | SQL in der Datenbank (BE-03)                             |
| Textvergleich         | Codepoints                 | `COLLATE "C"` auf PostgreSQL, H2 ist schon binär (BE-08) |
| Gleiche Sortierwerte  | Reihenfolge des Auftretens | Gruppenschlüssel als Tie-Breaker (BE-09)                 |
| Gespeicherte Metriken | kleine Ausdruckssprache    | SQL der Zieldatenbank, unverändert eingebettet (BE-10)   |
| Zahlen                | JavaScript-`number`        | auf 15 signifikante Stellen gerundet (BE-12)             |
| Dialekte              | –                          | `SqlDialect`: PostgreSQL, H2, eigene (BE-07)             |

Weil H2 unquotierte Namen sonst großschreibt, läuft es mit `DATABASE_TO_LOWER=TRUE`, damit
Metrik-Ausdrücke die kleingeschriebenen Spalten treffen.

## Fehler

Semantische Fehler sind 422 mit `error_type`: `INVALID_COLUMN_ERROR`, `INVALID_METRIC_ERROR`,
`INVALID_OPERATOR_ERROR`, `INVALID_TIME_GRAIN_ERROR`, `INVALID_TIME_RANGE_ERROR`,
`INVALID_ORDERBY_ERROR`, `DUPLICATE_METRIC_LABEL_ERROR`, sonst `INVALID_QUERY_ERROR`.

## Siehe auch

- [Zeitbereiche](zeitbereiche.md)
- [Orakel-Tests](orakel-tests.md)
- [Ergebnis-Cache](ergebnis-cache.md)
- [REST-Vertrag](rest-vertrag.md)
