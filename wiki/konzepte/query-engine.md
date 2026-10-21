---
typ: konzept
quellen:
  - docs/DECISIONS.md (ADR-008, ADR-026)
  - docs/developer-guide/11-backend-anbindung.md
  - docs/backend-handbuch/01-ueberblick.md
  - docs/backend-handbuch/14-architekturentscheidungen.md (BE-03, BE-07 … BE-12)
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/query/QueryCompiler.java
aktualisiert: 2026-10-21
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
7. **Paginierung:** `row_offset`, dann `row_limit` (0 … 50 000).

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
