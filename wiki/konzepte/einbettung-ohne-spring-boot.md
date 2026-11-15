---
typ: konzept
quellen:
  - docs/integration-bestehende-anwendung.md
  - backend/examples/plain-spring-host/README.md
  - backend/examples/plain-spring-host/src/main/java/com/example/app/bi/DashboardApiConfiguration.java
  - backend/examples/plain-spring-host/src/main/java/com/example/app/bi/DashboardAccessInterceptor.java
  - backend/examples/plain-spring-host/src/main/java/com/example/app/AppLogin.java
  - backend/examples/plain-spring-host/frontend/src/api/app-fetch.ts
  - packages/dashboard/src/api/http-client.ts
aktualisiert: 2026-11-15
tags: [integration, backend, frontend, sicherheit]
---

# Einbettung ohne Spring Boot

Wie das Dashboard in eine vorhandene Anwendung kommt, die Spring Framework ohne Spring Boot nutzt
und eine eigene Anmeldung hat. Die Seite verdichtet die
[Integrationsanleitung](../quellen/integrationsanleitung-ohne-spring-boot.md); der vollständige Code
steht in [plain-spring-host](../entitaeten/plain-spring-host.md).

## Warum es geht

Von Spring Boot braucht die Bibliothek zur Laufzeit nichts. Nur `QuasarDashboardAutoConfiguration`
und eine Annotation an `QuasarDashboardProperties` verweisen auf Boot-Klassen; Repositories, Services
und Controller sind öffentliche Klassen mit öffentlichen Konstruktoren
([Anleitung, 1](../../docs/integration-bestehende-anwendung.md)). Das folgt aus der Bauweise ohne
Component Scanning ([Spring-Boot-Backend](../entitaeten/spring-boot-backend.md), Verdrahtung).

Die Abhängigkeit wird mit `exclude(group = "org.springframework.boot")` eingebunden, sonst kämen
Spring Boot, ein eingebetteter Tomcat und fremde Versionsvorgaben in den Build. Hinzu kommen
`spring-webmvc` und Jackson 3. Der Test `runsWithoutSpringBoot` prüft den Ausschluss.

## Zwei Kontexte

```mermaid
flowchart TB
  subgraph root[Anwendungskontext]
    app[Services, JPA, QueryDSL]
    roles[CallerRoles]
  end
  subgraph child[Kontext des DispatcherServlet auf /api/bi/*]
    lib[Beans der Bibliothek]
    exp[Export, Dataset-Registrierung]
  end
  child -- sieht --> root
  root -. sieht nichts von .-> child
```

Ein zusätzlicher `DispatcherServlet` auf `/api/bi/*` bekommt `DashboardApiConfiguration` als
Konfiguration. Sein Kontext ist ein Kind des Anwendungskontexts. Der Anwendungskontext behält genau
eine `DataSource` und einen `PlatformTransactionManager` und bekommt nur eine neue Bean,
`CallerRoles`. Injektionen per Typ bleiben damit eindeutig (Test
`nothingOfTheDashboardLeaksIntoTheApplicationContext`).

Folgen der Handverdrahtung ([Anleitung, 6.1](../../docs/integration-bestehende-anwendung.md)):

- **Nur `quasar-dashboard.api-prefix` wirkt als Property**, weil die Controller sie direkt aus dem
  Environment lesen. Sie ist der Pfad unterhalb der Servlet-Zuordnung: `/api/bi/*` plus `/v1` ergibt
  `/api/bi/v1`. Alle anderen Einstellungen (Cache, Zeitlimit, Zeilenlimit, Abfragen je Request)
  stehen als Konstruktor-Argumente in der Konfigurationsklasse.
- **Der Transaktionsmanager der Reporting-Datenbank ist keine Bean.** Er steckt nur im
  `TransactionTemplate`, damit `@Transactional` der Anwendung nicht mehrdeutig wird.
- Nach einem Update der Bibliothek wird die Klasse mit `QuasarDashboardAutoConfiguration`
  verglichen; neue Konstruktor-Parameter zeigen sich als Compile-Fehler.
- Die längere Servlet-Zuordnung gewinnt: `/api/bi/*` liegt neben `/api/*` der vorhandenen REST-API,
  und deren Servlet-Filter (Anmeldung, CSRF, Logging) gelten automatisch mit.

## Reporting-Datenbank

Die Bibliothek läuft nur auf PostgreSQL ab 14 und H2 2.x
([Query-Engine](query-engine.md), [Metadaten-Speicher](metadaten-speicher.md)). Eine Anwendung auf
Oracle, Informix oder SQL Server bekommt deshalb eine eigene Reporting-Datenbank auf PostgreSQL:

- **Schema per Liquibase:** ein eigenes Changelog mit einer **Kopie** der `schema.sql` der
  Bibliothek und den Reporting-Tabellen. Kopie statt Verweis, weil sich sonst mit einer neuen
  Version die Prüfsumme eines ausgeführten Changesets änderte.
- **Eine flache Tabelle je Dataset**, Namen klein in snake_case, Zeit in UTC, Index auf der
  Zeitspalte. Das passt zur Engine, die je Dataset genau eine Tabelle ohne Joins abfragt.
- **Export über QueryDSL:** Die Zeilen kommen aus einer Abfrage auf den Entities. Was Hibernate
  automatisch tut (`@SQLRestriction`, Mandanten, Konverter), gilt damit auch im Dashboard. Ein
  Dataset direkt auf einer Entity-Tabelle zeigte dagegen auch ausgeblendete Zeilen.
- **Nach jedem Export `cache.clear()`**, sonst zeigen Charts bis zum Ablauf der TTL alte Werte
  ([Ergebnis-Cache](ergebnis-cache.md)).
- **H2 statt PostgreSQL** (Tests, Prototypen) braucht `DATABASE_TO_LOWER=TRUE` und für Liquibase die
  Klasse `LowerCaseH2Database`: Liquibase setzt für H2 groß gespeicherte Namen voraus und findet
  seine Tabellen sonst beim zweiten Start nicht ([Bekannte Probleme, P-06](../analysen/bekannte-probleme.md)).

Der Preis: eine weitere Datenbank im Betrieb und Daten, die so aktuell sind wie der letzte Ladelauf
([Anleitung, 2 und 9](../../docs/integration-bestehende-anwendung.md)).

## Rechte

Die Bibliothek prüft keine Identitäten (BE-14). Ohne Spring Security übernimmt das ein
`HandlerInterceptor`:

- `CallerRoles` ist eine Schnittstelle mit einer Methode: die Rollen des Aufrufers oder `null`. Die
  Anwendung implementiert sie mit ihrer Anmeldung.
- Leser dürfen lesen und abfragen, Bearbeiter alles. `POST …/chart/data` ist ein Lesezugriff, weil
  die Abfrage im Body steht.
- Der Interceptor erkennt die Abfrage an `HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE`, also an
  der Zuordnung, die Spring MVC gefunden hat. Eine anders geschriebene URL kann einen Schreibzugriff
  so nicht als Abfrage ausgeben. Alles Unbekannte verlangt die Bearbeiter-Rolle (fail closed).
- 401 und 403 kommen vom Interceptor, alle anderen Fehler behalten das Format der Bibliothek
  ([REST-Vertrag](rest-vertrag.md)).

Rechte je Dataset lassen sich nicht am Pfad ablesen; die Logik dafür zeigt der
[Reporting-Service](../entitaeten/reporting-service.md). Der Ergebnis-Cache kennt keinen Nutzer:
Liefert ein Dataset je Nutzer andere Zeilen, muss der Cache aus sein
([Anleitung, 7](../../docs/integration-bestehende-anwendung.md)).

## Anmeldung im Frontend

Der HTTP-Client der Bibliothek sendet `credentials: 'omit'`
([http-client.ts](../../packages/dashboard/src/api/http-client.ts)). Die Anmeldung der App muss
deshalb über die Option `fetch` von `createQuasarDashboard` mitgegeben werden; axios-Interceptoren
der App greifen nicht. Das Beispiel löst es so:

| Baustein     | Backend                                                                                          | Frontend                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| Anmeldung    | `POST /api/session` setzt ein Cookie mit `HttpOnly` und `SameSite=Strict`                        | `appFetch` sendet `credentials: 'same-origin'`                                      |
| CSRF         | jeder Request einer Sitzung außer `GET`, `HEAD`, `OPTIONS` braucht `X-Requested-With`, sonst 403 | `appFetch` setzt den Header immer                                                   |
| Sitzungsende | 401                                                                                              | `createDashboardFetch` ruft `session.expire()`, die Antwort geht unverändert zurück |
| Skripte      | HTTP Basic, ohne CSRF-Header                                                                     | –                                                                                   |

Die CSRF-Regel trifft auch `POST …/chart/data`
([AppLogin.java](../../backend/examples/plain-spring-host/src/main/java/com/example/app/AppLogin.java)).
Ohne den Header lädt in einer Cookie-Sitzung deshalb kein Chart, nicht nur kein Speichern. Die
Antwort muss unverändert an die Bibliothek zurückgehen, weil ihr Client daraus seine Fehlertypen
macht.

Das widerspricht nicht der Vertragsregel „keine Cookies, Auth per Header“
([Quelle Kap. 11](../quellen/entwicklerhandbuch-backend-anbindung.md)): Sie beschreibt den Standard
des Clients; der Host darf ihn über `fetch` ersetzen.

## Oberfläche je Rolle

- Routen tragen `meta.access`; ein Guard schickt Unangemeldete zur Anmeldung und Nutzer ohne Rolle
  auf eine Hinweisseite.
- `QdDashboard` bekommt `:editable` nur für Bearbeiter.
- Leser bekommen im Beispiel eine eigene, schlichte Liste der veröffentlichten Dashboards auf Basis
  von `useDashboardApi()`; Entwürfe sehen sie nicht. Die Alternative sind die Listen der Bibliothek
  mit `readonly`, das alles ausblendet, was anlegt, ändert oder löscht
  ([Bekannte Probleme, P-08](../analysen/bekannte-probleme.md)).
- **Das Frontend steuert nur die Sichtbarkeit.** Der Schutz liegt im Interceptor; die Browser-Tests
  prüfen das mit handgemachten Anfragen aus einer Leser-Sitzung (403).
- Einzelne Charts lassen sich ohne gespeicherten Chart einbetten: `QdChartRenderer` mit Parametern
  aus `getVizPlugin(type).defaults()` plus Dataset und Metrik
  ([Viz-Plugins](viz-plugins.md)).

## Die beiden Beispiel-Hosts im Vergleich

|              | [Reporting-Service](../entitaeten/reporting-service.md) | [plain-spring-host](../entitaeten/plain-spring-host.md)     |
| ------------ | ------------------------------------------------------- | ----------------------------------------------------------- |
| Rahmen       | Spring Boot 4.1, Auto-Konfiguration                     | Spring Framework 7.0.8, Beans von Hand                      |
| Web          | eingebetteter Server von Spring Boot                    | Jetty 12.1, eigener `DispatcherServlet` neben der REST-API  |
| Schema       | Flyway                                                  | Liquibase                                                   |
| Analysedaten | getrennte Warehouse-Verbindung                          | Reporting-Tabelle, gefüllt per QueryDSL-Export              |
| Anmeldung    | JWT, Spring Security                                    | Session-Cookie mit CSRF-Header oder HTTP Basic, Interceptor |
| Rechte       | Rollen und Rechte je Dataset                            | Rollen (Leser, Bearbeiter)                                  |
| Frontend     | keins                                                   | Quasar-App mit Browser-Tests                                |
| Tests        | 16 im Backend                                           | 58 im Backend (JUnit 4), 25 Unit, 35 Browser                |

## Alternativen

- **Eigener Spring-Boot-Dienst** nach dem Muster des Reporting-Service: keine Handverdrahtung, dafür
  eine zweite Auslieferung, ein Reverse Proxy und eine Anmeldung über Prozessgrenzen.
- **Direkt auf der operativen Datenbank:** nicht geprüft. Für Oracle wären ein eigenes DDL, ein
  `SqlDialect` und voraussichtlich Änderungen am Compiler nötig (`ILIKE`, `IS NOT DISTINCT FROM`).
- **Anwendung auf Spring Boot 4 mit JPA:** Dann gilt der Integrationsguide des Backend-Handbuchs.
  Zu beachten: gemeinsamer `JpaTransactionManager`, Chart-Abfragen sehen nicht geflushte Entities
  nicht, `@Primary` bei einer eigenen `Clock` oder einem eigenen `JsonMapper`
  ([Anleitung, 13](../../docs/integration-bestehende-anwendung.md)).

**Offen:** Ob die Zielanwendung eine PostgreSQL-Reporting-Datenbank betreiben kann und wie sich ihr
Frontend heute am CXF-Backend anmeldet, ist nicht geklärt (Gespräch, 2026-11-14). Davon hängt ab,
welcher Teil des Beispiels unverändert übernommen werden kann.

## Siehe auch

- [plain-spring-host](../entitaeten/plain-spring-host.md)
- [Spring-Boot-Backend](../entitaeten/spring-boot-backend.md)
- [Dashboard-Bibliothek](../entitaeten/dashboard-bibliothek.md)
- [Ergebnis-Cache](ergebnis-cache.md)
- [Metadaten-Speicher](metadaten-speicher.md)
- [Teststrategie](teststrategie.md)
