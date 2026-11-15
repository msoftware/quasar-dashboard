---
typ: entitaet
quellen:
  - README.md
  - backend/examples/reporting-service/README.md
  - docs/backend-handbuch/14-architekturentscheidungen.md (BE-21)
  - docs/backend-handbuch/08-erweitern.md (8.4)
  - backend/examples/reporting-service/src/main/java/com/example/reporting/DatasetAccessFilter.java
aktualisiert: 2026-11-15
tags: [backend, beispiel, integration]
---

# Beispielanwendung `reporting-service`

Eine echte Host-Anwendung mit eigenem Gradle-Build unter `backend/examples/reporting-service`. Sie
zeigt, wie man die Backend-Bibliothek in Produktion einbindet: Flyway-Migrationen, eine getrennte
Warehouse-Verbindung für Analysedaten, JWT-Rollen, CORS und Rechte pro Dataset
([README](../../README.md)).

Sie ist der Host **mit** Spring Boot. Das Gegenstück ohne Spring Boot und mit eigenem Frontend ist
[plain-spring-host](plain-spring-host.md); eine Gegenüberstellung steht in
[Einbettung ohne Spring Boot](../konzepte/einbettung-ohne-spring-boot.md#die-beiden-beispiel-hosts-im-vergleich).

## Einbindung der Bibliothek

Die Anwendung bindet das Backend als **Composite Build** ein (`includeBuild("../..")`). Gradle ersetzt
die Abhängigkeit `de.jentsch.quasardashboard:quasar-dashboard-backend:0.1.0-SNAPSHOT` durch den
lokalen Quellcode. Änderungen an der Bibliothek wirken also sofort, ohne `publishToMavenLocal`
(Gespräch, 2026-10-21).

Bauen und testen: `./gradlew -p examples/reporting-service build` (im Ordner `backend/`).

## Warum ein eigener Build

BE-21: Die Beispielanwendung ist eine Vorlage zum Kopieren und zugleich ein Test der öffentlichen
API. Ändert sich die API der Bibliothek, schlägt ihr Build fehl
([Kap. 14](../../docs/backend-handbuch/14-architekturentscheidungen.md)).

## Rechte pro Dataset

`DatasetAccessFilter` prüft jede Route, die Zeilen eines Datasets liest. Seit dem
[Code-Review 2026-10](../analysen/code-review-2026-10.md):

- Pfade werden unterhalb des Servlet-Kontextpfads und unter `quasar-dashboard.api-prefix` verglichen
  (vorher fest `/api/v1`, mit anderem Präfix griff der Filter nie). `SecurityConfiguration` nimmt das
  Präfix ebenfalls aus den Properties.
- Fail closed: Nennt eine Abfrage kein Dataset, bekommen Viewer 403.
- Bodys werden höchstens bis 1 MiB gelesen, darüber 413.
- `GET /chart/{id}/data` prüft `datasource_id` des Charts; das ist sicher, weil die Bibliothek
  gespeicherte Abfragen immer auf diesem Dataset ausführt.

Tests: `DashboardApiIntegrationTest` (unter anderem `checksPermissionsBelowAServletContextPath`,
`refusesOversizedQueryBodies`) und `CustomApiPrefixTest`, zusammen 16 Tests
([Kap. 8.4](../../docs/backend-handbuch/08-erweitern.md)). Die Migration
`V3__quasar_dashboard_version_columns.sql` zeigt, wie ein Host eine Schemaänderung der Bibliothek
nachzieht.

**Offen:** Die README der Beispielanwendung ist noch nicht als eigene Quelle eingelesen.

## Siehe auch

- [Spring-Boot-Backend](spring-boot-backend.md)
- [plain-spring-host](plain-spring-host.md)
- [Entwicklungsumgebung](../konzepte/entwicklungsumgebung.md)
