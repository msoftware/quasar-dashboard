---
typ: quelle
quellen:
  - backend/examples/plain-spring-host/README.md
aktualisiert: 2026-11-15
tags: [backend, frontend, beispiel, integration]
---

# Quelle: README der Beispielanwendung `plain-spring-host`

Die Einstiegsseite der Beispielanwendung (Englisch). Sie beschreibt den Aufbau aus Backend und
Frontend, ordnet jede Datei einem Abschnitt der Anleitung zu und nennt die Befehle zum Bauen,
Starten und Testen.

Datei: [backend/examples/plain-spring-host/README.md](../../backend/examples/plain-spring-host/README.md)

## Kernaussagen

- Das Projekt ist das geprüfte Gegenstück zur
  [Integrationsanleitung](integrationsanleitung-ohne-spring-boot.md): Die dort gezeigten Klassen,
  das Liquibase-Changelog, die Frontend-Dateien und die Tests stehen hier vollständig.
- Das Backend ist ein eigener Gradle-Build, der die Bibliothek per `includeBuild("../..")` aus den
  Quellen übersetzt. Seine Versionen sind die der Anwendung, für die die Anleitung geschrieben
  wurde. Das Frontend ist ein Paket des pnpm-Workspace und nutzt die Bibliothek ebenfalls aus den
  Quellen.
- Das Paket `com.example.app` steht für die vorhandene Anwendung, `com.example.app.bi` für das, was
  die Integration hinzufügt. Im Frontend gilt dieselbe Teilung: Anmeldung, Layout und Bestellseite
  sind Bestand, `boot/dashboard.ts`, `src/pages/bi` und zwei Charts auf der Bestellseite sind neu.
- Ein Jetty liefert alles aus: Anmeldefilter und Anmelde-Endpunkt, die REST-API der Anwendung, die
  Dashboard-API unter `/api/bi/v1` und das gebaute Frontend.
- Befehle: `./gradlew -p examples/plain-spring-host build` (58 Tests),
  `pnpm --filter plain-spring-host-frontend test` (25 Unit-Tests), `pnpm test:e2e:host`
  (35 Browser-Tests), `./gradlew -p examples/plain-spring-host run` (Server auf Port 8080).
- Als Vorlage: sieben Schritte vom Kopieren des Pakets `bi` bis zur Übernahme der Boot-Datei ins
  eigene Frontend.

## Abgleich mit dem Code

Dateilisten, Testzahlen und Ports stimmen mit dem Projekt überein (nachgezählt am 2026-11-15). Keine
Abweichungen.

## Betroffene Wiki-Seiten

[plain-spring-host](../entitaeten/plain-spring-host.md),
[Einbettung ohne Spring Boot](../konzepte/einbettung-ohne-spring-boot.md),
[Teststrategie](../konzepte/teststrategie.md),
[Entwicklungsumgebung](../konzepte/entwicklungsumgebung.md)
