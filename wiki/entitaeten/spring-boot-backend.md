---
typ: entitaet
quellen:
  - docs/backend-handbuch/01-ueberblick.md
  - docs/backend-handbuch/14-architekturentscheidungen.md
  - docs/DECISIONS.md (ADR-026)
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard
aktualisiert: 2026-10-21
tags: [backend, java, spring-boot]
---

# Spring-Boot-Backend `backend/`

Eine Java-21/Spring-Boot-4.1.1-Bibliothek (Gradle 9.8), die den REST-Vertrag auf einer
JDBC-Datenbank umsetzt. Sie gehört nicht zum pnpm-Workspace und ist mit dem Frontend nur über den
Vertrag verbunden.

## Module

| Modul                                  | Art           | Inhalt                                                                                   |
| -------------------------------------- | ------------- | ---------------------------------------------------------------------------------------- |
| `quasar-dashboard-backend`             | Bibliothek    | Auto-Konfiguration, Controller, Services, Query-Engine, Dialekte                         |
| `quasar-dashboard-backend-sample-data` | Bibliothek    | Beispieldaten des Mock-Backends (4 Fakten-Tabellen, 4 Datasets, 10 Charts, 3 Dashboards) |
| `quasar-dashboard-backend-demo`        | Anwendung     | Bibliothek plus Beispieldaten auf H2, Profil `postgres`                                  |
| `examples/reporting-service`           | eigener Build | [Reporting-Service](reporting-service.md)                                                |

Gruppe `de.jentsch.quasardashboard`, Version `0.1.0-SNAPSHOT`
([Kap. 1](../../docs/backend-handbuch/01-ueberblick.md)).

## Architektur

```mermaid
flowchart LR
  ctrl[web] --> svc[service]
  svc --> meta[metadata / list / dashboard]
  svc --> q[query / time / sql]
  meta --> mdb[(Metadaten qd_*)]
  q --> adb[(Analyse-DB)]
```

- **Bibliothek statt Server** (BE-01): eine Abhängigkeit genügt, jede Komponente ist eine
  ersetzbare Bean.
- **`JdbcClient` statt JPA** (BE-04), Requests als `JsonNode` (BE-06), explizite Transaktionen über
  `TransactionTemplate` (BE-15).
- **Keine Sicherheitsschicht** (BE-14): Anmeldung und Rechte regelt Spring Security der Host-App.
- Metadaten (`qd_*`) und Analysedaten können in getrennten Datenbanken liegen
  (`AnalyticsDataSourceProvider`).

## Qualität

- Kompiliert mit `-Xlint:all -Werror` (BE-20).
- Tests auf H2 und eingebettetem PostgreSQL 18 (BE-19), 86 Orakel-Fälle aus dem Mock-Backend.
- Stand 2026-10-21: 503 Tests, Abdeckung 99,9 % der Anweisungen und 99 % der Zweige (Commits
  `3cdddde`, `409349c`, [Backend-Handbuch Kap. 9](../../docs/backend-handbuch/09-testen.md)).

## Bekannte Punkte

Derzeit keine offenen. Behobene Fehler mit Hintergrund (Cache mit `fixed-now`, Slug-Konflikt,
`JsonMapper`-Ersatz) stehen in [Bekannte Probleme](../analysen/bekannte-probleme.md).

## Siehe auch

- [Query-Engine](../konzepte/query-engine.md)
- [Ergebnis-Cache](../konzepte/ergebnis-cache.md)
- [Orakel-Tests](../konzepte/orakel-tests.md)
- [Entwicklungsumgebung](../konzepte/entwicklungsumgebung.md)
- [Quelle: Architekturentscheidungen](../quellen/backend-architekturentscheidungen.md)
