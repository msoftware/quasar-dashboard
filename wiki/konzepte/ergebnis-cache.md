---
typ: konzept
quellen:
  - docs/DECISIONS.md (ADR-008, ADR-026)
  - docs/backend-handbuch/14-architekturentscheidungen.md (BE-13)
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/query/ResultCache.java
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/service/ChartDataService.java
aktualisiert: 2026-10-21
tags: [backend, cache, performance]
---

# Ergebnis-Cache

Zwischenspeicher für Abfrageergebnisse von `POST /chart/data`, damit Dashboards mit vielen Charts
die Datenbank nicht bei jedem Aufruf erneut belasten.

## Java-Backend

- In-Memory-**LRU mit TTL**, Standard 5 Minuten und 500 Einträge (`quasar-dashboard.cache.*`).
  TTL 0 schaltet ihn ab.
- Schlüssel: Dataset-ID, `result_type`, das `QueryObject` wie gesendet und die aufgelösten
  Zeitgrenzen. Relative Bereiche wie „Last week“ bekommen so mit fortschreitender Zeit neue
  Einträge.
- `force: true` umgeht den Cache. Treffer melden `is_cached: true`.
- Änderungen an Fakten-Tabellen werden erst nach Ablauf der TTL sichtbar.
- Die TTL läuft auf der **Systemuhr**, nicht auf der fachlichen Uhr `quasarDashboardClock`. Sonst
  liefen Einträge bei gesetztem `fixed-now` nie ab; behoben in Commit `d57b631`
  (Gespräch, 2026-10-21).

Quellen: [ADR-026](../../docs/DECISIONS.md),
[ChartDataService.java](../../backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/service/ChartDataService.java).

## Mock-Backend

Simuliert den Cache nur: identische Abfragen ohne `force` werden mit `is_cached: true` gemeldet
(ADR-008).

## Siehe auch

- [Query-Engine](query-engine.md)
- [Determinismus](determinismus.md)
