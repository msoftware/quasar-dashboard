---
typ: entitaet
quellen:
  - docs/backend-handbuch/13-implementierungsdetails.md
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

## Verdrahtung

Die Bibliothek nutzt **kein Component Scanning**. `QuasarDashboardAutoConfiguration` erzeugt alles
über `@Bean`-Methoden mit Konstruktor-Injektion, Controller kommen per `@Import` hinzu; ihr Pfad ist
der Platzhalter `${quasar-dashboard.api-prefix:/api/v1}`. Repositories, Services, Compiler und
Executor tragen keine Spring-Annotationen und lassen sich ohne Kontext testen
([Kap. 13.1](../../docs/backend-handbuch/13-implementierungsdetails.md)).

- Ersetzbare Beans sind `@ConditionalOnMissingBean`; Uhr und `JsonMapper` werden **per Name**
  (`quasarDashboardClock`, `quasarDashboardJsonMapper`) und `@Qualifier` gebunden, damit eine
  gleichartige Bean der Anwendung nicht versehentlich greift.
- Fehlt ein `PlatformTransactionManager`, nimmt die Bibliothek einen `DataSourceTransactionManager`.
  Fehlt ein `JsonMapper`, legt sie einen eigenen an (seit `409349c` über zwei bedingte
  Bean-Methoden).
- Eigene `SqlDialect`-Beans mit `@Order` kommen vor die eingebauten.
- CORS entsteht nur, wenn `quasar-dashboard.cors.allowed-origins` gesetzt ist.
- Kein `@Transactional`: Transaktionen laufen sichtbar über `TransactionTemplate` (BE-15). Die
  Validierung läuft davor; einen gleichzeitig vergebenen Slug fängt `DashboardService.writing` ab
  und meldet 409.

## HTTP-Schicht

- Bodies kommen als `String` und werden selbst geparst: der `Content-Type` ist egal (auch
  `text/plain`), und es gibt keine Spring-Fehler in fremdem Format.
- IDs kommen als `String`: alles außer positiven Ganzzahlen ergibt **404**, nicht 400; Dashboards
  versuchen zuerst eine ID, dann einen Slug.
- Listen und Anlegen sind mit und ohne Schrägstrich am Ende gemappt (`/chart/` und `/chart`).
- Antwort-Hüllen sind Records in `web/Responses` (`Single`, `Page`, `Result`, `ColumnValues`,
  `Message`, `Error`). CSV-Dateinamen stehen in `Content-Disposition`, Nicht-ASCII nach RFC 6266.

## Interna im Detail

[Metadaten-Speicher](../konzepte/metadaten-speicher.md) (Schema, Repositories, Zustand),
[Query-Engine](../konzepte/query-engine.md) (Compiler und Wertabbildung),
[Ergebnis-Cache](../konzepte/ergebnis-cache.md).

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
