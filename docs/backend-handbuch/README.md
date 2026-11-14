# Backend-Handbuch `quasar-dashboard-backend`

Dieses Handbuch richtet sich an Java-Entwicklerinnen und -Entwickler, die das Backend für
`@jentsch/quasar-dashboard` betreiben, in ein eigenes Spring-Boot-Backend einbauen oder
weiterentwickeln. Es beschreibt die REST-Schnittstelle, die Query-Engine, den Aufbau des Codes und
die empfohlene Integration.

> **Kurzfassung:** `quasar-dashboard-backend` ist eine Spring-Boot-Bibliothek (Java 21, Spring Boot
> 4.1.1). Als Abhängigkeit eingebunden, registriert sie per Auto-Konfiguration die komplette
> Superset-ähnliche REST-API des Frontends, legt ihre Metadaten-Tabellen `qd_*` an und übersetzt jede
> Chart-Abfrage in parametrisiertes SQL für PostgreSQL oder H2. Authentifizierung, die Auswahl der
> Datasets und die Datenbanken bestimmt die Host-Anwendung.

## Lesepfade

| Ich möchte …                                     | Lies                                                                                                                                                                                             |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| das Backend in fünf Minuten ausprobieren         | [Schnellstart](02-schnellstart.md)                                                                                                                                                               |
| eine fertige Host-Anwendung als Vorlage          | [`backend/examples/reporting-service`](../../backend/examples/reporting-service/README.md)                                                                                                       |
| die Bibliothek in mein Spring-Boot-Backend bauen | [Integrationsguide](03-integrationsguide.md) → [Konfiguration](04-konfiguration.md) → [Best Practices](10-best-practices.md)                                                                     |
| einen Endpunkt oder ein Feld nachschlagen        | [REST-API](05-rest-api.md) → [Query-Engine](06-query-engine.md)                                                                                                                                  |
| verstehen, wie der Code arbeitet                 | [Überblick](01-ueberblick.md) → [Architektur und Code](07-architektur-und-code.md)                                                                                                               |
| die Bibliothek ohne Spring Boot einbauen         | [Integration in eine bestehende Anwendung ohne Spring Boot](../integration-bestehende-anwendung.md) → [`backend/examples/plain-spring-host`](../../backend/examples/plain-spring-host/README.md) |
| eine weitere Datenbank anbinden                  | [Erweitern](08-erweitern.md#81-eigener-sql-dialekt)                                                                                                                                              |
| am Code des Backends arbeiten                    | [Am Backend entwickeln](12-am-backend-entwickeln.md) → [Architektur und Code](07-architektur-und-code.md) → [Implementierungsdetails](13-implementierungsdetails.md) → [Testen](09-testen.md)    |
| verstehen, warum das Backend so gebaut ist       | [Architekturentscheidungen](14-architekturentscheidungen.md)                                                                                                                                     |
| Tests für Bibliothek oder Host schreiben         | [Testen](09-testen.md)                                                                                                                                                                           |
| ein Problem lösen                                | [Fehlerbehebung und FAQ](11-fehlerbehebung-faq.md)                                                                                                                                               |

## Inhaltsverzeichnis

1. [Überblick](01-ueberblick.md) – Leistungsumfang, Module, Architektur, Datenhaltung
2. [Schnellstart](02-schnellstart.md) – Demo-Server, erste Requests, Frontend anbinden
3. [Integrationsguide](03-integrationsguide.md) – Schritt für Schritt ins eigene Backend
4. [Konfiguration](04-konfiguration.md) – Properties, Beans, Überschreibpunkte, CORS, Logging
5. [REST-API](05-rest-api.md) – alle Endpunkte mit Feldern, Validierung, Beispielen und Fehlern
6. [Query-Engine](06-query-engine.md) – vom `QueryObject` zum SQL: Metriken, Filter, Zeit, Sortierung
7. [Architektur und Code](07-architektur-und-code.md) – Pakete, Klassen, Abläufe, Invarianten
8. [Erweitern](08-erweitern.md) – eigener SQL-Dialekt, Datenquellen-Routing, Engine im eigenen Code
9. [Testen](09-testen.md) – Testaufbau der Bibliothek, Orakel-Tests, Tests in der Host-Anwendung
10. [Best Practices](10-best-practices.md) – Sicherheit, Datenmodell, Performance, Betrieb
11. [Fehlerbehebung und FAQ](11-fehlerbehebung-faq.md)
12. [Am Backend entwickeln](12-am-backend-entwickeln.md) – Einrichtung, Gradle, Demo-App, Dev-Proxy,
    Debugging, PostgreSQL, Beispieldaten, Checklisten
13. [Implementierungsdetails](13-implementierungsdetails.md) – Verdrahtung, Compiler, Wertabbildung,
    Cache, Metadaten, Transaktionen, Zeit, Dialekte, Zustand
14. [Architekturentscheidungen](14-architekturentscheidungen.md) – 22 Entscheidungen mit Kontext,
    Alternativen und Konsequenzen

Verwandte Dokumente:

- [`backend/README.md`](../../backend/README.md) – Kurzreferenz im Modul
- [`backend/examples/reporting-service`](../../backend/examples/reporting-service/README.md) – getestete
  Beispielanwendung zum Integrationsguide
- [Entwicklerhandbuch, Kapitel 11 „Backend-Anbindung“](../developer-guide/11-backend-anbindung.md) – der
  REST-Vertrag aus Sicht des Frontends
- [ADR-026](../DECISIONS.md#adr-026-spring-boot-backend-library) – Entwurfsentscheidungen und
  Abweichungen vom Mock-Backend

## Begriffe

| Begriff                     | Bedeutung                                                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Logische Datenbank**      | Eintrag in `qd_database` (Name, Backend-Typ). Wird über `AnalyticsDataSourceProvider` einer JDBC-`DataSource` zugeordnet. |
| **Dataset**                 | Eine Tabelle einer logischen Datenbank mit freigegebenen Spalten und gespeicherten Metriken (`qd_dataset`).               |
| **`type_generic`**          | Grobtyp einer Spalte: `0` numerisch, `1` Text, `2` zeitlich, `3` boolesch. Steuert Filter, Zeitachsen und Sortierung.     |
| **Gespeicherte Metrik**     | Benannter SQL-Aggregatausdruck eines Datasets, z. B. `revenue` = `SUM(amount)`.                                           |
| **Ad-hoc-Metrik**           | Im Request definierte Metrik (`expressionType: "SIMPLE"`, Aggregat + Spalte). Wird aus einer Whitelist erzeugt.           |
| **Chart**                   | Gespeicherte Visualisierung: `viz_type`, `params` (UI-Zustand) und `query_context` (die Abfrage).                         |
| **Dashboard**               | Raster aus Charts und Markdown-Kacheln (`position_json`) mit Metadaten wie nativen Filtern (`json_metadata`).             |
| **`QueryContext`**          | Body von `POST /chart/data`: Dataset, eine oder mehrere `QueryObject`s, Ergebnistyp und -format.                          |
| **`QueryObject`**           | Eine semantische Abfrage: Spalten, Metriken, Filter, Zeitbereich, Zeitraster, Sortierung, Limit.                          |
| **`QueryResult`**           | Ergebnis einer Abfrage: Spaltennamen und -typen, Zeilen, angewendete Filter, Zeitgrenzen, angezeigtes SQL.                |
| **Metadaten-DB**            | Die Datenbank der Host-Anwendung (`spring.datasource`) mit den Tabellen `qd_*`.                                           |
| **Analyse-DB**              | Die Datenbank mit den Fakten-Tabellen der Datasets. Standardmäßig dieselbe wie die Metadaten-DB.                          |
| **Dialekt**                 | `SqlDialect`: datenbankspezifische SQL-Bausteine (Zeitraster, Casts, Kollation, `LIMIT`).                                 |
| **Referenz-Engine, Orakel** | Die Query-Engine des Mock-Backends (`packages/mock-backend`). Ihre exportierten Ergebnisse prüfen das Java-Backend.       |

## Versionen und Voraussetzungen

| Komponente   | Version                                                     |
| ------------ | ----------------------------------------------------------- |
| Java         | 21 (Gradle-Toolchain)                                       |
| Spring Boot  | 4.1.1 (Spring Framework 7, Jackson 3 `tools.jackson.*`)     |
| PostgreSQL   | 14 oder neuer (`date_bin` für 5/15/30-Minuten-Raster)       |
| H2           | 2.x (Tests, Demo, Prototypen)                               |
| Gradle       | 9.8 über den Wrapper `backend/gradlew` (keine Installation) |
| Frontend-API | REST-Vertrag `/api/v1` von `@jentsch/quasar-dashboard`      |
