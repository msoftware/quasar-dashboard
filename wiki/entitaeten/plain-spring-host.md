---
typ: entitaet
quellen:
  - backend/examples/plain-spring-host/README.md
  - docs/integration-bestehende-anwendung.md
  - backend/examples/plain-spring-host/src/main/java/com/example/app
  - backend/examples/plain-spring-host/src/test/java/com/example/app
  - backend/examples/plain-spring-host/frontend
  - .github/workflows/ci.yml
  - .github/workflows/e2e.yml
aktualisiert: 2026-11-15
tags: [backend, frontend, beispiel, integration]
---

# Beispielanwendung `plain-spring-host`

Eine Host-Anwendung **ohne Spring Boot** unter `backend/examples/plain-spring-host`, mit Backend und
Frontend. Sie ist das geprüfte Gegenstück zur
[Integrationsanleitung](../quellen/integrationsanleitung-ohne-spring-boot.md): Was die Anleitung an
Code zeigt, steht hier vollständig und wird getestet
([README](../../backend/examples/plain-spring-host/README.md)). Die Mechanismen dahinter erklärt
[Einbettung ohne Spring Boot](../konzepte/einbettung-ohne-spring-boot.md).

## Aufbau

```mermaid
flowchart LR
  spa[Quasar-App<br/>frontend/] --> login
  subgraph jetty[Jetty 12.1]
    login[AppLogin<br/>Filter /api/*]
    sess[SessionServlet<br/>/api/session]
    orders[OrdersApiServlet<br/>/api/*]
    ds[DispatcherServlet<br/>/api/bi/*]
    static[DefaultServlet<br/>/ gebautes Frontend]
  end
  login --> sess
  login --> orders
  login --> ds
  orders --> app[(app: operative DB)]
  ds --> bi[(bi: Reporting-DB)]
```

- **Backend:** eigener Gradle-Build mit Composite Build (`includeBuild("../..")`) wie der
  [Reporting-Service](reporting-service.md). Versionen der Zielanwendung: Spring Framework 7.0.8,
  Hibernate ORM 7.4.14.Final, QueryDSL 7.7, Jackson 3.2.4, Jetty 12.1.14 (ee11), Liquibase 4.31.1,
  JUnit 4 ([Anleitung, Einleitung](../../docs/integration-bestehende-anwendung.md)).
- **Frontend:** Quasar-App (`@quasar/app-vite`) als Paket `plain-spring-host-frontend` des
  pnpm-Workspace, Hash-Routing, Bibliothek aus den Quellen (Alias) oder mit `QD_USE_DIST=true` aus
  `packages/dashboard/dist`.
- **Teilung Bestand und Integration:** `com.example.app` steht für die vorhandene Anwendung,
  `com.example.app.bi` für das Neue. Im Frontend sind Anmeldung, Layout und die Seite
  „Bestellungen“ der Bestand; neu sind `boot/dashboard.ts`, `src/pages/bi` und zwei Charts auf der
  Bestellseite.
- Beide Datenbanken sind H2 im Speicher: `app` für die operative, `bi` für die Reporting-Datenbank.
  Der PostgreSQL-Treiber liegt im Klassenpfad, die Verbindung steht in `dashboard.properties`.

## Backend-Teile

| Teil                                                 | Aufgabe                                                                                       |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `bi/DashboardApiConfiguration`                       | die Beans der Bibliothek von Hand verdrahtet; Reporting-`DataSource`, Liquibase               |
| `bi/DashboardAccessInterceptor`, `bi/CallerRoles`    | Rechte für Leser (`BI_VIEWER`) und Bearbeiter (`BI_EDITOR`); Brücke zur Anmeldung             |
| `bi/LowerCaseH2Database`                             | Liquibase auf H2 mit `DATABASE_TO_LOWER`: fragt den Treiber, wie Namen gespeichert sind       |
| `bi/BiCatalog`                                       | registriert Datenbank und Dataset `order_facts` beim Start, idempotent                        |
| `bi/OrderFactsExport`                                | füllt `bi.order_facts` über eine QueryDSL-Abfrage, leert den Ergebnis-Cache                   |
| `db/bi/changelog.xml`                                | Liquibase: Kopie der `schema.sql` der Bibliothek und die Reporting-Tabelle                    |
| `HostServer`                                         | Jetty mit beiden Kontexten; liefert das gebaute Frontend aus, wenn es existiert               |
| `AppLogin`, `SessionServlet`                         | Platzhalter für die Anmeldung: Session-Cookie mit CSRF-Header, HTTP Basic für Skripte         |
| `AppConfig`, `OrderService`, `OrderLine`, `Customer` | die vorhandene Anwendung: JPA, QueryDSL, `@Transactional`, Soft-Delete (`@SQLRestriction`)    |
| `OrdersApiServlet`, `DemoData`                       | Platzhalter für die REST-API der Anwendung (in der Zielanwendung CXF); Bestellungen zum Start |

`DemoData` legt sieben gültige und eine stornierte Bestellposition an: EMEA 1900,00, AMER 930,00,
APAC 485,00, zusammen 3315,00. Die Browser-Tests prüfen genau diese Zahlen in den Charts
([DemoData.java](../../backend/examples/plain-spring-host/src/main/java/com/example/app/DemoData.java)).

Die Anmeldung kennt drei feste Demo-Nutzer mit den Rollen Leser, Bearbeiter und „keine BI-Rolle“
(siehe README). Sie sind ein Platzhalter und im Code so gekennzeichnet; eine echte Anwendung bringt
ihre eigene Anmeldung mit.

## Frontend-Teile

| Teil                                           | Aufgabe                                                                                         |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `src/api/app-fetch.ts`                         | jeder Request mit Session-Cookie und Header `X-Requested-With`; 401 der Dashboard-API meldet ab |
| `src/boot/dashboard.ts`                        | `createQuasarDashboard` mit `apiPrefix: '/api/bi/v1'` und dem `fetch` der App                   |
| `src/stores/session.ts`, `src/boot/session.ts` | wer angemeldet ist und mit welchen Rollen, auch nach einem Neuladen (`GET /api/session`)        |
| `src/router/routes.ts`, `src/router/guard.ts`  | `meta.access` je Route (`public`, `user`, `viewer`, `editor`), Entscheidung im Guard            |
| `src/layouts/MainLayout.vue`                   | Menü je Rolle; bei beendeter Sitzung zur Anmeldung und danach zurück auf die Seite              |
| `src/pages/bi/ReportsPage.vue`                 | eigene Liste der veröffentlichten Dashboards für Leser, gebaut auf `useDashboardApi()`          |
| `src/pages/bi/*Page.vue`                       | Seitenkomponenten der Bibliothek: Dashboard, Dashboard-Liste, Charts, Chart-Builder, Datasets   |
| `src/pages/OrdersPage.vue`                     | Bestandsseite mit zwei eingebetteten Charts (`QdChartRenderer` mit Parametern)                  |

Boot-Reihenfolge: `i18n` → `session` → `dashboard`
([quasar.config.ts](../../backend/examples/plain-spring-host/frontend/quasar.config.ts)).

## Tests

| Art                    | Anzahl | Befehl                                                        |
| ---------------------- | -----: | ------------------------------------------------------------- |
| Backend (JUnit 4)      |     58 | `./gradlew -p examples/plain-spring-host build` in `backend/` |
| Frontend-Unit (Vitest) |     25 | `pnpm --filter plain-spring-host-frontend test`               |
| Browser (Playwright)   |     35 | `pnpm test:e2e:host` im Wurzelverzeichnis                     |

Backend, nachgezählt am 2026-11-15:

- `AbstractDashboardApiTest` mit 17 Fällen über HTTP gegen den echten Server, einmal mit H2
  (`DashboardApiOnH2Test`) und einmal mit eingebettetem PostgreSQL (`DashboardApiOnPostgresTest`):
  Servlet-Zuordnung, Liquibase, Rechte, Export, Cache, CSV, Fehlerformat, kein Spring Boot im
  Klassenpfad, nichts vom Dashboard im Anwendungskontext.
- `DashboardAccessInterceptorTest` (9): die Rechtematrix ohne Server.
- `AppSessionTest` (11): Cookie-Eigenschaften, CSRF-Header, Abmelden, Auslieferung des Frontends.
- `RestartOnPostgresTest` (1) und `RestartOnH2Test` (3): Neustart auf derselben
  Reporting-Datenbank; auf H2 zusätzlich, dass `LowerCaseH2Database` gewählt wird und H2 ohne
  `DATABASE_TO_LOWER` weiter funktioniert.

Browser-Tests: `e2e/start-host.mjs` baut Frontend und Backend und startet den Server auf Port 18090.
Gemockt wird nichts. Vor jedem Test löscht eine Fixture alle Charts und Dashboards; die Tests legen
über die REST-API an, was sie brauchen. Sechs Specs: `login` (8), `roles` (6), `orders` (3),
`viewer` (9), `editor` (6), `session` (3).

Zusätzlich geprüft (Gespräch, 2026-11-14 und 2026-11-15):

- **Gegenprobe:** Mit zwei absichtlich eingebauten Fehlern (Bearbeitungsmodus für alle, kein
  CSRF-Header) scheiterten 19 Browser-Tests und 4 Unit-Tests. Im Backend scheiterten 9 Tests, als
  das Leeren des Caches entfernt und jeder `POST` als Lesezugriff gewertet wurde.
- **Varianten:** alle 35 Browser-Tests auch mit `QD_USE_DIST=true`; die Specs `login`, `orders` und
  `viewer` (20 Tests) auch gegen den Dev-Server mit Proxy.

## CI

- `ci.yml`, Job `backend`: baut und testet das Backend des Beispiels bei jedem Push
  ([ci.yml](../../.github/workflows/ci.yml)).
- `ci.yml`, Job `frontend`: Lint, Typprüfung und die 25 Unit-Tests laufen mit, weil das Frontend ein
  Workspace-Paket ist (`pnpm -r`).
- `e2e.yml`, Job `host-e2e`: die Browser-Tests, nachts und auf Abruf
  ([e2e.yml](../../.github/workflows/e2e.yml)).

**Offen:** Der Job `host-e2e` ist noch nie auf GitHub gelaufen; lokal liefen die Browser-Tests nur
unter Windows (Stand 2026-11-15).

## Grenzen

- CXF, Wicket und die `web.xml`-Variante sind nicht nachgebildet; für CXF steht ein einfaches
  Servlet auf `/api/*`.
- Oracle, Informix und SQL Server als Datenbank der Bibliothek sind nicht geprüft.
- H2 als Reporting-Datenbank braucht für Liquibase die Klasse `LowerCaseH2Database` samt Eintrag
  unter `META-INF/services`, sonst scheitert ein Neustart auf derselben Datenbank
  ([Bekannte Probleme, P-06](../analysen/bekannte-probleme.md)). PostgreSQL braucht das nicht.

## Siehe auch

- [Einbettung ohne Spring Boot](../konzepte/einbettung-ohne-spring-boot.md)
- [Reporting-Service](reporting-service.md)
- [Spring-Boot-Backend](spring-boot-backend.md)
- [Teststrategie](../konzepte/teststrategie.md)
- [Entwicklungsumgebung](../konzepte/entwicklungsumgebung.md)
- [Quelle: README des Beispiels](../quellen/plain-spring-host-readme.md)
