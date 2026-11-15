---
typ: konzept
quellen:
  - README.md
  - docs/backend-handbuch/12-am-backend-entwickeln.md
  - docs/backend-handbuch/14-architekturentscheidungen.md (BE-22)
  - apps/demo/quasar.config.ts
  - backend/quasar-dashboard-backend-demo/src/main/resources/application.yml
  - docs/developer-guide/11-backend-anbindung.md
  - backend/examples/plain-spring-host/README.md
  - backend/examples/plain-spring-host/frontend/quasar.config.ts
  - backend/examples/plain-spring-host/frontend/playwright.config.ts
aktualisiert: 2026-11-15
tags: [entwicklung, ports, proxy]
---

# Entwicklungsumgebung

Wie Frontend und Backend lokal zusammenspielen: Ports, Betriebsarten, Dev-Proxy und typische
Stolperfallen. Ausführlich in
[Backend-Handbuch, Kap. 12](../../docs/backend-handbuch/12-am-backend-entwickeln.md).

## Ports

| Port | Wer                                                                       |
| ---- | ------------------------------------------------------------------------- |
| 9000 | Demo-Dev-Server (`pnpm dev`); ist er belegt, weicht Quasar auf 9001 … aus |
| 9010 | eigener Dev-Server der E2E-Tests (`QD_E2E_PORT`, ADR-022)                 |
| 8080 | Demo-Backend (`bootRun`), anderer Port mit `--args='--server.port=8082'`  |
| 5005 | Debugger bei `bootRun --debug-jvm`                                        |

Die Beispielanwendung [plain-spring-host](../entitaeten/plain-spring-host.md) hat eigene Ports
([README](../../backend/examples/plain-spring-host/README.md)):

| Port  | Wer                                                                                                                            |
| ----- | ------------------------------------------------------------------------------------------------------------------------------ |
| 8080  | `HostServer` (`./gradlew -p examples/plain-spring-host run`), anderer Port mit `--args=9090`                                   |
| 9100  | Dev-Server ihres Frontends (`pnpm --filter plain-spring-host-frontend dev`)                                                    |
| 18090 | Server der Browser-Tests (`pnpm test:e2e:host`), damit ein von Hand gestarteter Server auf 8080 nie versehentlich benutzt wird |

Port 8080 teilt sie sich mit dem Demo-Backend: Beide gleichzeitig brauchen einen anderen Port für
eines von beiden.

## Dev-Proxy (BE-22)

Mit `QD_API_PROXY=http://localhost:8080` leitet der Quasar-Dev-Server `/api` an das Backend weiter.
Der Browser bleibt auf einem Origin, CORS ist überflüssig. Der Proxy setzt `changeOrigin: true` und
**entfernt den `Origin`-Header**: Spring behandelt eine Anfrage, deren `Origin` vom `Host` abweicht,
als Cross-Origin, und schreibende Anfragen bekämen sonst 403
([quasar.config.ts](../../apps/demo/quasar.config.ts)).

Ohne Proxy (`VITE_API_BASE_URL`) braucht das Backend den Origin des Frontends in
`quasar-dashboard.cors.allowed-origins`. Die Demo erlaubt `http://localhost:9000` und `http://127.0.0.1:9000`
(`application.yml` der Demo). Läuft das
Frontend auf 9001, antwortet jede API-Anfrage mit 403 (Gespräch, 2026-10-21).

### Dev-Proxy mit Session-Cookie

Das Frontend von `plain-spring-host` leitet `/api` ebenfalls weiter, Ziel ist `HOST_API` (Standard
`http://localhost:8080`). Weil der Browser nur mit dem Dev-Server spricht, funktionieren das
Session-Cookie (`SameSite=Strict`) und die CSRF-Regel des Backends ohne CORS-Konfiguration. Die
Browser-Tests für Anmeldung, Bestellseite und Leser-Dashboards liefen auch gegen diesen Dev-Server
([quasar.config.ts](../../backend/examples/plain-spring-host/frontend/quasar.config.ts),
[Anleitung, 10.6](../../docs/integration-bestehende-anwendung.md)). Anders als die Demo entfernt
dieser Proxy den `Origin`-Header nicht; das Backend des Beispiels prüft ihn nicht.

## PowerShell

Umgebungsvariablen setzt man so:
`$env:VITE_MOCK_API = "false"; $env:QD_API_PROXY = "http://localhost:8080"; pnpm dev`.

## Stolperfallen

### JAR-Datei im laufenden Betrieb ersetzt

Die Demo-App lädt die Backend-Bibliothek aus `build/libs/…-0.1.0-SNAPSHOT.jar`. Ein `./gradlew build`
in einem zweiten Terminal überschreibt die Datei, während das Backend läuft. Klassen, die danach
nachgeladen werden, passen nicht zu den schon geladenen. Einzelne Endpunkte antworten dann mit 500 in
der Spring-Standardform (`timestamp`, `status`, `error`, `path`), andere funktionieren weiter. Abhilfe:
Backend neu starten. So aufgetreten am 2026-10-21 bei `GET /dashboard/` (Gespräch; dokumentiert in
Kap. 12.4 und 12.12, Commit `d85f367`).

### Weitere

- `Task 'buildRun' not found`: der Task heißt `bootRun`.
- „Whitelabel Error Page“ auf `http://localhost:8080/`: das Backend hat keine Startseite, die
  Oberfläche ist das Frontend.
- Leere Charts bei „Last week“: `fixed-now` wurde geleert, die Beispieldaten enden am 2026-06-30.
- `plain-spring-host` startet ohne Oberfläche: `HostServer` liefert das Frontend nur aus, wenn
  `frontend/dist/spa` gebaut ist (`pnpm --filter plain-spring-host-frontend build`), sonst nur die
  APIs.
- Start scheitert mit `Table "databasechangelog" already exists`: Liquibase auf einer
  wiederverwendeten H2-Datenbank mit `DATABASE_TO_LOWER`, ohne die Klasse `LowerCaseH2Database` des
  Beispiels ([Bekannte Probleme, P-06](../analysen/bekannte-probleme.md)).
- 403 `Missing X-Requested-With header` in `plain-spring-host`: Schreibzugriff einer Cookie-Sitzung
  ohne CSRF-Header, etwa mit `curl` und Cookie. Skripte nutzen HTTP Basic
  ([Einbettung ohne Spring Boot](einbettung-ohne-spring-boot.md#anmeldung-im-frontend)).

## Siehe auch

- [Demo-App](../entitaeten/demo-app.md)
- [Spring-Boot-Backend](../entitaeten/spring-boot-backend.md)
- [plain-spring-host](../entitaeten/plain-spring-host.md)
- [Determinismus](determinismus.md)
