---
typ: analyse
quellen:
  - README.md
  - docs/DECISIONS.md
  - docs/developer-guide/02-architektur.md
  - docs/backend-handbuch/01-ueberblick.md
aktualisiert: 2026-10-22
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
  host[Host-App<br/>z. B. Demo-App] --> lib[Dashboard-Bibliothek]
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
   Router, Pinia, i18n, Sicherheit und Datenbank. Die [Demo-App](entitaeten/demo-app.md) und der
   [Reporting-Service](entitaeten/reporting-service.md) zeigen die Einbindung.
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
  wurde.
- Noch nicht eingelesen: Benutzerhandbuch, die meisten Kapitel des Entwickler- und
  Backend-Handbuchs, `CHANGELOG.md`, `IMPLEMENTATION_REPORT.md`, die README des Reporting-Service.
  Vorschläge für die nächsten Ingests stehen im [Log](log.md).

## Siehe auch

- [Index](index.md)
- [Superset](entitaeten/superset.md)
