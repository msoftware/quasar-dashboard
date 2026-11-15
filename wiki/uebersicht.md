---
typ: analyse
quellen:
  - README.md
  - docs/DECISIONS.md
  - docs/developer-guide/02-architektur.md
  - docs/backend-handbuch/01-ueberblick.md
  - docs/integration-bestehende-anwendung.md
  - backend/examples/plain-spring-host/README.md
aktualisiert: 2026-11-15
tags: [uebersicht, synthese]
---

# Übersicht: das Projekt in einem Bild

Das Gesamtbild des Quasar-Dashboard-Projekts, verdichtet aus allen bisher eingelesenen Quellen.
Einstieg für Menschen und für das LLM vor jeder größeren Frage.

## Worum es geht

Eine **Superset-ähnliche Dashboard-Bibliothek für Quasar 2**: Datasets durchsuchen, Charts im
Chart-Builder bauen, Dashboards mit Raster-Layout und nativen Filtern zusammenstellen. Dahinter steht
eine Superset-ähnliche REST-API, für die es zwei Implementierungen gibt.

```mermaid
flowchart LR
  host[Host-App<br/>Demo-App, plain-spring-host] --> lib[Dashboard-Bibliothek]
  lib -->|REST /api/v1| api{{REST-Vertrag}}
  api --> mock[Mock-Backend<br/>TypeScript, im Browser]
  api --> java[Spring-Boot-Backend<br/>Java, SQL]
  mock -. Orakel: 86 Fälle .-> java
```

## Die tragenden Ideen

1. **Ein Vertrag, zwei Backends.** Das [Mock-Backend](entitaeten/mock-backend.md) ist die
   ausführbare Spezifikation. Das [Spring-Boot-Backend](entitaeten/spring-boot-backend.md) muss in
   den [Orakel-Tests](konzepte/orakel-tests.md) dieselben Zahlen liefern. Vertragsänderungen laufen
   immer zuerst durch das Mock-Backend.
2. **Semantik statt SQL.** Der Client schickt nur `QueryObject`s, nie SQL. Die
   [Query-Engine](konzepte/query-engine.md) übersetzt sie, im Java-Backend in genau ein
   parametrisiertes Statement.
3. **Determinismus überall.** Festes „jetzt“ (2026-06-30), Seed 42, UTC, abschaltbare Animationen:
   Demo, Tests und beide Backends rechnen gleich ([Determinismus](konzepte/determinismus.md)).
4. **Bibliotheken statt Anwendungen.** Frontend wie Backend sind einbettbar; die Host-App behält
   Router, Pinia, i18n, Sicherheit und Datenbank. Drei Hosts zeigen die Einbindung: die
   [Demo-App](entitaeten/demo-app.md) (Frontend), der
   [Reporting-Service](entitaeten/reporting-service.md) (Backend mit Spring Boot) und
   [plain-spring-host](entitaeten/plain-spring-host.md) (Backend ohne Spring Boot samt Frontend mit
   Anmeldung und Rollen). Wie das ohne Spring Boot und mit einer Datenbank geht, die die Bibliothek
   nicht unterstützt, erklärt [Einbettung ohne Spring Boot](konzepte/einbettung-ohne-spring-boot.md).
5. **Strenge Grenzen.** [Abhängigkeitsregeln](konzepte/abhaengigkeitsregeln.md) per ESLint, gekapselte
   Fremdbibliotheken, `-Werror` im Java-Build, hohe Testabdeckung, CI bei jedem Push. Zur Laufzeit
   begrenzen Zeilenlimit, Abfragezahl und Timeout jeden Request, und `version` verhindert, dass
   gleichzeitige Bearbeitungen sich still überschreiben
   ([Code-Review 2026-10](analysen/code-review-2026-10.md)).
6. **Erweiterbar ohne Fork.** Eigene [Viz-Plugins](konzepte/viz-plugins.md), eigene SQL-Dialekte,
   ersetzbare Beans, Slots in den Seitenkomponenten.

## Wo es hakt

- [Widersprüche](analysen/widersprueche.md) und [Bekannte Probleme](analysen/bekannte-probleme.md):
  derzeit nichts offen. Die erledigten Einträge erklären, warum Cache, Slug-Prüfung,
  `JsonMapper`-Ersatz, Serien-Rang und Kaskaden-Filter so gebaut sind und wo die Doku nachgebessert
  wurde. Der Bau des Hosts ohne Spring Boot brachte drei weitere: das Zeitlimit für die Wertelisten
  der Filter (P-07), `readonly` für die Listen (P-08) und Liquibase auf H2 mit `DATABASE_TO_LOWER`
  (P-06).
- Die Bibliothek unterstützt nur PostgreSQL und H2. Für Anwendungen auf Oracle, Informix oder SQL
  Server ist der geprüfte Weg eine eigene Reporting-Datenbank; der direkte Weg ist nicht untersucht
  ([Einbettung ohne Spring Boot](konzepte/einbettung-ohne-spring-boot.md)).
- Noch nicht eingelesen: Benutzerhandbuch, die meisten Kapitel des Entwickler- und
  Backend-Handbuchs, `CHANGELOG.md`, `IMPLEMENTATION_REPORT.md`, die README des Reporting-Service.
  Vorschläge für die nächsten Ingests stehen im [Log](log.md).

## Siehe auch

- [Index](index.md)
- [Superset](entitaeten/superset.md)
