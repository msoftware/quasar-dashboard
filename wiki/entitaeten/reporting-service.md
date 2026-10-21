---
typ: entitaet
quellen:
  - README.md
  - backend/examples/reporting-service/README.md
  - docs/backend-handbuch/14-architekturentscheidungen.md (BE-21)
aktualisiert: 2026-10-21
tags: [backend, beispiel, integration]
---

# Beispielanwendung `reporting-service`

Eine echte Host-Anwendung mit eigenem Gradle-Build unter `backend/examples/reporting-service`. Sie
zeigt, wie man die Backend-Bibliothek in Produktion einbindet: Flyway-Migrationen, eine getrennte
Warehouse-Verbindung für Analysedaten, JWT-Rollen, CORS und Rechte pro Dataset
([README](../../README.md)).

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

**Offen:** Die README der Beispielanwendung ist noch nicht als eigene Quelle eingelesen.

## Siehe auch

- [Spring-Boot-Backend](spring-boot-backend.md)
- [Entwicklungsumgebung](../konzepte/entwicklungsumgebung.md)
