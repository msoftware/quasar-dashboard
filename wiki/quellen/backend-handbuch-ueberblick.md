---
typ: quelle
quellen:
  - docs/backend-handbuch/01-ueberblick.md
aktualisiert: 2026-10-21
tags: [backend, architektur]
---

# Quelle: Backend-Handbuch, Kapitel 1 „Überblick“

Was die Spring-Boot-Bibliothek leistet und bewusst nicht leistet, ihre Module, Schichten, der Weg
einer Chart-Abfrage, das Datenmodell und das Verhältnis zum Mock-Backend.

Datei: [docs/backend-handbuch/01-ueberblick.md](../../docs/backend-handbuch/01-ueberblick.md)

## Kernaussagen

- Leistet: die komplette REST-API unter `/api/v1`, eine Query-Engine mit 17 Filteroperatoren,
  Metadaten-Tabellen `qd_*` (PostgreSQL und H2), Ergebnis-Cache, CORS, Superset-ähnliche Fehler,
  Auto-Konfiguration und Beispieldaten.
- Leistet bewusst nicht: Authentifizierung und Rechte, Datasets über REST anlegen, freies SQL,
  asynchrone Abfragen, Rison.
- Drei Module: `quasar-dashboard-backend` (Bibliothek), `-sample-data` (Beispieldaten),
  `-demo` (lauffähige Anwendung).
- Schichten: `web` → `service` → `metadata`/`list`/`dashboard` sowie `query`/`time`/`sql`; kein JPA,
  nur `JdbcClient`.
- Metadaten und Analysedaten sind getrennt. JSON-Dokumente liegen als `TEXT`, `qd_dashboard_chart`
  ist aus `position_json` abgeleitet.
- Gewollte Unterschiede zum Mock-Backend: SQL statt In-Memory, Gleichstände über Gruppenschlüssel,
  gespeicherte Metriken als SQL, Tabellen statt `localStorage`, Datasets per Registrierung.

## Betroffene Wiki-Seiten

[Spring-Boot-Backend](../entitaeten/spring-boot-backend.md),
[Query-Engine](../konzepte/query-engine.md), [Dashboard-Layout](../konzepte/dashboard-layout.md),
[Ergebnis-Cache](../konzepte/ergebnis-cache.md), [REST-Vertrag](../konzepte/rest-vertrag.md)
