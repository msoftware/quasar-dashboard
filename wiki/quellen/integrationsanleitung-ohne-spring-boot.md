---
typ: quelle
quellen:
  - docs/integration-bestehende-anwendung.md
aktualisiert: 2026-11-15
tags: [integration, backend, frontend, spring]
---

# Quelle: Anleitung „Integration in eine bestehende Anwendung ohne Spring Boot“

Eine Schritt-für-Schritt-Anleitung in 15 Abschnitten für den Einbau des Dashboards in eine
Anwendung, die es schon gibt: Java 21, Spring Framework 7 **ohne Spring Boot**, JPA mit Hibernate,
QueryDSL, Jetty mit CXF und Wicket, im Frontend Vue 3 mit Quasar. Sie ergänzt den Integrationsguide
des Backend-Handbuchs (der Spring Boot 4 und PostgreSQL voraussetzt) und den Schnellstart des
Entwicklerhandbuchs (der von einer neuen Quasar-App ausgeht).

Datei: [docs/integration-bestehende-anwendung.md](../../docs/integration-bestehende-anwendung.md)

## Kernaussagen

- **Die Bibliothek läuft ohne Spring Boot.** Nur die Auto-Konfigurationsklasse und eine Annotation
  an `QuasarDashboardProperties` verweisen auf Boot-Klassen. Die Abhängigkeit wird mit
  `exclude(group = "org.springframework.boot")` eingebunden, dazu `spring-webmvc` und Jackson 3
  (Abschnitt 1, 4).
- **Der Knackpunkt ist die Datenbank.** Metadaten und Abfragen laufen nur auf PostgreSQL ab 14 und
  H2 2.x. Empfohlen ist eine eigene Reporting-Datenbank auf PostgreSQL mit den `qd_*`-Tabellen und
  flachen Reporting-Tabellen, eine je Dataset (Abschnitt 2, 5).
- **Ein eigener `DispatcherServlet`** auf `/api/bi/*` neben dem CXF-Servlet. Seine Konfiguration
  `DashboardApiConfiguration` verdrahtet die Beans der Bibliothek von Hand. Der Kontext ist ein Kind
  des Anwendungskontexts, der vom Dashboard nichts sieht (Abschnitt 3, 6).
- **Nur `quasar-dashboard.api-prefix` wirkt als Property.** Alle anderen Einstellungen stehen als
  Konstruktor-Argumente in der Konfigurationsklasse (Abschnitt 6.1).
- **Rechte über einen `HandlerInterceptor`** statt Spring Security. Die Schnittstelle `CallerRoles`
  ist die Brücke zur vorhandenen Anmeldung. `POST …/chart/data` gilt als Lesezugriff und wird an der
  Zuordnung erkannt, die Spring MVC gefunden hat, nicht an der URL (Abschnitt 7).
- **Datasets ohne `ApplicationRunner`:** eine `InitializingBean` nach Liquibase, idempotent mit
  festen IDs (Abschnitt 8).
- **QueryDSL füllt die Reporting-Tabelle.** Der Export liest über die Entities, damit Soft-Delete,
  Mandanten und Joins wie in der Anwendung gelten, und leert danach den Ergebnis-Cache
  (Abschnitt 9).
- **Frontend:** Bestandsaufnahme der vorhandenen App, dann eine Boot-Datei, die die Anmeldung über
  die Option `fetch` mitgibt, Routen je Rolle unter dem vorhandenen Layout und eingebettete Charts
  mit `QdChartRenderer` (Abschnitt 10).
- **Betrieb:** zwei Datenbanken sichern, `statement_timeout` an der Datenbankrolle, UTC, Export nur
  auf einer Instanz (Abschnitt 12).
- **Alternativen:** eigener Spring-Boot-Dienst hinter einem Reverse Proxy, direkt auf der operativen
  Datenbank (nicht geprüft, Aufwand für Oracle skizziert), Hinweise für Anwendungen auf Spring
  Boot 4 mit JPA (Abschnitt 13).
- Abschnitt 14 listet 13 Fehlerbilder mit Ursache und Lösung, Abschnitt 15 eine Checkliste.

## Abgleich mit dem Code

- **Geprüft durch ein Projekt.** Die Java-Beispiele der Abschnitte 4 bis 11 und die
  Frontend-Beispiele in Abschnitt 10 stammen aus
  [plain-spring-host](../entitaeten/plain-spring-host.md), teils gekürzt. Die Zahlen der Anleitung
  stimmen mit dem Code überein (nachgezählt am 2026-11-15): 58 Backend-Tests, 25 Unit-Tests,
  35 Browser-Tests.
- **Nicht geprüft**, in der Anleitung so gekennzeichnet: Oracle, Informix und SQL Server als
  Datenbank der Bibliothek, CXF und Wicket selbst, die `web.xml`-Variante in 6.2, im Frontend
  vue-i18n im Legacy-Modus, Vuex, ein anderes Icon-Set, axios, `@quasar/app-webpack` und die
  Anmeldung per Token.
- **`credentials: 'omit'`** (10.3) steht so in
  [http-client.ts](../../packages/dashboard/src/api/http-client.ts).
- Drei Hinweise der ersten Fassung führten zu Korrekturen am Code (alle am 2026-11-15); die
  Anleitung beschreibt seitdem den neuen Stand:
  - Abschnitt 12 nannte, dass das Zeitlimit nicht für Wertelisten gilt. Jetzt gilt es
    → [Bekannte Probleme, P-07](../analysen/bekannte-probleme.md).
  - Abschnitt 10.4 nannte, dass die Listen keinen Leser-Modus haben. Jetzt gibt es `readonly`
    → [Bekannte Probleme, P-08](../analysen/bekannte-probleme.md).
  - Abschnitt 11 und 14 nannten H2 „nur als frische Datenbank“. Jetzt erklärt die Anleitung die
    Ursache und die Klasse `LowerCaseH2Database`
    → [Bekannte Probleme, P-06](../analysen/bekannte-probleme.md).
- Das Listing in 6.1 zeigt den neuen Konstruktor von `DatasetService` mit dem `QueryExecutor`.
- Abschnitt 13.3 (Spring Boot 4 mit JPA) beruht auf einem Prüfprojekt außerhalb des Repositories
  (Gespräch, 2026-11-14). Im Repository gibt es dafür keinen Test.

## Betroffene Wiki-Seiten

[Einbettung ohne Spring Boot](../konzepte/einbettung-ohne-spring-boot.md),
[plain-spring-host](../entitaeten/plain-spring-host.md),
[Spring-Boot-Backend](../entitaeten/spring-boot-backend.md),
[Reporting-Service](../entitaeten/reporting-service.md),
[Dashboard-Bibliothek](../entitaeten/dashboard-bibliothek.md),
[Ergebnis-Cache](../konzepte/ergebnis-cache.md),
[Metadaten-Speicher](../konzepte/metadaten-speicher.md),
[Teststrategie](../konzepte/teststrategie.md),
[Entwicklungsumgebung](../konzepte/entwicklungsumgebung.md),
[Bekannte Probleme](../analysen/bekannte-probleme.md), [Übersicht](../uebersicht.md)
