---
typ: konzept
quellen:
  - docs/DECISIONS.md (ADR-008, ADR-026)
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
