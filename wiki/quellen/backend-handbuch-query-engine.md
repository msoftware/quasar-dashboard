---
typ: quelle
quellen:
  - docs/backend-handbuch/06-query-engine.md
aktualisiert: 2026-10-21
tags: [backend, query-engine, sql]
---

# Quelle: Backend-Handbuch, Kapitel 6 „Query-Engine“

Wie das Java-Backend ein `QueryObject` in SQL übersetzt, ausführt und die Werte abbildet:
Grundprinzip, Reihenfolge, Abfragearten, Spalten, Metriken, Filter mit Typumwandlung, Zeitbereiche
mit Beispielen, Zeitraster je Dialekt, Top-N-Serien, Sortierung, Ergebniswerte, Cache-Schlüssel, ein
kommentiertes SQL-Beispiel und die Sicherheit der SQL-Erzeugung.

Datei: [docs/backend-handbuch/06-query-engine.md](../../docs/backend-handbuch/06-query-engine.md)

## Kernaussagen

- Der Client schickt nie SQL. Bezeichner kommen nur aus den Metadaten, Werte sind gebundene
  Parameter, Aggregate kommen aus einer Whitelist oder aus registrierten Metriken.
- Fünf Abfragearten: aggregiert, Rohdaten, Samples, nur SQL, konstante Zeile.
- Filter-SQL je Operator mit genauer `NULL`-Semantik und Typumwandlung der Werte.
- Zeitbereiche mit 15 aufgelösten Beispielen, Kappung am Monatsende und ungültigen Ausdrücken;
  Zeitraster je Dialekt (`date_trunc`/`date_bin` auf PostgreSQL, `DATE_TRUNC`/`DATEADD` auf H2).
- Series-Limit als `JOIN` auf eine Top-N-Unterabfrage; bei gleichem Rang gewinnt der kleinere
  Serienwert.
- Gruppierungsspalten als Tie-Breaker machen die Reihenfolge deterministisch (gewollte Abweichung
  von der Referenz, ADR-026).
- Cache-Schlüssel `datasetId|resultType|<QueryObject als JSON>|from|to`.

## Abgleich mit dem Code

- **Stimmt mit `QueryCompiler`, `QueryExecutor` und `ResultCache` überein:** Abfragearten, die
  Spalten aller Samples mit Metriken, 422 bei Kollision von Spalte und Metrik-Label, alle
  Filterregeln samt `1=0` und leerem `NOT IN`, Typumwandlung, Wirkungslosigkeit von `time_grain`
  ohne zeitliche Spalte, Top-N-`JOIN`, Tie-Breaker, Wertabbildung, Cache-Schlüssel. Vieles davon ist
  seit dem Testausbau vom 2026-10-21 durch Unit-Tests belegt.
- **Vereinfacht:** Die H2-Formel für 5/15/30 Minuten lautet im Code
  `DATEADD(MINUTE, CAST(FLOOR(DATEDIFF(MINUTE, …)) …)`, das Kapitel lässt den `CAST` weg. Für das
  Verständnis unerheblich.
- **Nicht genannt:** Ein `TEMPORAL_RANGE` mit einem Wert, der kein String ist, wirkt im Java-Backend
  wie `No filter` (`IS NOT NULL`).
- **Abweichung zur Referenz (P-04):** „Bei Gleichstand gewinnt der kleinere Serienwert“ gilt für Java.
  Die Referenz vergleicht den JSON-Text der Serienwerte und behält bei Zahlen `10` vor `9`. Per Versuch
  belegt, siehe [Bekannte Probleme](../analysen/bekannte-probleme.md).

## Betroffene Wiki-Seiten

[Query-Engine](../konzepte/query-engine.md), [Zeitbereiche](../konzepte/zeitbereiche.md),
[Ergebnis-Cache](../konzepte/ergebnis-cache.md), [Bekannte Probleme](../analysen/bekannte-probleme.md)
