---
typ: konzept
quellen:
  - docs/backend-handbuch/13-implementierungsdetails.md (13.6)
  - docs/DECISIONS.md (ADR-008, ADR-026)
  - docs/backend-handbuch/14-architekturentscheidungen.md (BE-13)
  - docs/backend-handbuch/06-query-engine.md (6.11)
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/query/ResultCache.java
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/service/ChartDataService.java
  - docs/integration-bestehende-anwendung.md (7, 9, 12)
aktualisiert: 2026-11-15
tags: [backend, cache, performance]
---

# Ergebnis-Cache

Zwischenspeicher für Abfrageergebnisse von `POST /chart/data`, damit Dashboards mit vielen Charts
die Datenbank nicht bei jedem Aufruf erneut belasten.

## Java-Backend

- In-Memory-**LRU mit TTL**, Standard 5 Minuten und 500 Einträge (`quasar-dashboard.cache.*`).
  TTL 0 schaltet ihn ab.
- Schlüssel: `datasetId|resultType|<QueryObject als JSON>|from|to`, also das `QueryObject` wie
  gesendet plus die aufgelösten Zeitgrenzen. Relative Bereiche wie „Last week“ bekommen so mit
  fortschreitender Zeit neue Einträge. Zwei Abfragen, die sich nur in der Reihenfolge der JSON-Felder
  unterscheiden, sind verschiedene Einträge; das Frontend erzeugt `QueryObject`s aber deterministisch
  ([Backend-Handbuch 6.11](../../docs/backend-handbuch/06-query-engine.md)).
- `force: true` umgeht den Cache. Treffer melden `is_cached: true`.
- Ergebnisse mit mehr als 10 000 Zeilen (`cache.max-rows-per-entry`) werden nicht gespeichert.
  Vorher konnten 500 Einträge à 50 000 Zeilen den Speicher füllen (BE-24, [Code-Review 2026-10](../analysen/code-review-2026-10.md)).
- Änderungen an Fakten-Tabellen werden erst nach Ablauf der TTL sichtbar.
- Die TTL läuft auf der **Systemuhr**, nicht auf der fachlichen Uhr `quasarDashboardClock`. Sonst
  liefen Einträge bei gesetztem `fixed-now` nie ab; behoben in Commit `d57b631`
  (Gespräch, 2026-10-21).

Quellen: [ADR-026](../../docs/DECISIONS.md),
[ChartDataService.java](../../backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/service/ChartDataService.java).

### Umsetzung

`ResultCache` ist eine `LinkedHashMap` mit `accessOrder = true` und überschriebenem
`removeEldestEntry` (LRU), alle Methoden `synchronized`. Abgelaufene Einträge verschwinden erst beim
nächsten `get`, es gibt keinen Hintergrund-Thread. Ein Treffer ist eine Kopie mit `is_cached: true`,
`queried_dttm` bleibt der Zeitpunkt der ursprünglichen Ausführung. `force: true` überspringt nur das
Lesen, das neue Ergebnis ersetzt den Eintrag. `clear()` leert alles, etwa nach einem ETL-Lauf
([Kap. 13.6](../../docs/backend-handbuch/13-implementierungsdetails.md)).

### Folgen für Hosts

Aus der [Integrationsanleitung](../../docs/integration-bestehende-anwendung.md) (Abschnitt 7, 9, 12):

- **Der Schlüssel kennt keinen Nutzer.** Liefert dasselbe Dataset je Nutzer oder Mandant andere
  Zeilen, muss der Cache aus sein, oder es gibt getrennte Datasets je Mandant.
- **Ein Ladelauf leert den Cache selbst.** Der Export in
  [plain-spring-host](../entitaeten/plain-spring-host.md) ruft am Ende `cache.clear()`; der Test
  `theExportClearsTheResultCache` belegt, dass neue Zeilen mit dem Export erscheinen und nicht erst
  nach Ablauf der TTL.
- **Je Instanz:** `clear()` leert nur den Cache der Instanz, auf der der Export läuft. Die übrigen
  Instanzen zeigen bis zum Ablauf der TTL alte Werte.
- Ohne Spring Boot wirken die Properties `quasar-dashboard.cache.*` nicht; TTL, Einträge und
  Zeilengrenze sind Konstruktor-Argumente von `ResultCache`
  ([Einbettung ohne Spring Boot](einbettung-ohne-spring-boot.md)).

## Mock-Backend

Simuliert den Cache nur: identische Abfragen ohne `force` werden mit `is_cached: true` gemeldet
(ADR-008). Auch hier gilt die Grenze von 10 000 Zeilen (`MAX_CACHED_ROWS` in
[chartData.ts](../../packages/mock-backend/src/handlers/chartData.ts)).

## Siehe auch

- [Query-Engine](query-engine.md)
- [Determinismus](determinismus.md)
- [Einbettung ohne Spring Boot](einbettung-ohne-spring-boot.md)
