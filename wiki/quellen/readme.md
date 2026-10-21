---
typ: quelle
quellen:
  - README.md
aktualisiert: 2026-10-21
tags: [monorepo, einstieg]
---

# Quelle: README des Repositorys

Die Einstiegsseite des Monorepos (Englisch). Sie listet die Pakete, die Schnellstarts mit Mock- und
Spring-Boot-Backend, alle Skripte, die Testarten und die Repository-Regeln.

Datei: [README.md](../../README.md)

## Kernaussagen

- Das Repository enthält vier Teile: die Bibliothek `@jentsch/quasar-dashboard`, das Mock-Backend
  `@jentsch/mock-backend`, die Demo-App und das Spring-Boot-Backend mit Beispielanwendung
  `reporting-service`.
- `pnpm dev` startet die Demo auf Port 9000 mit dem Mock-Backend im Browser (MSW). Die Daten sind
  deterministisch: Seed 42, „jetzt“ = 2026-06-30 UTC, Änderungen in `localStorage`, `?mswReset`
  stellt den Ausgangszustand her.
- Mit dem Spring-Boot-Backend: Backend per `bootRun` auf Port 8080, Demo mit
  `VITE_MOCK_API=false QD_API_PROXY=http://localhost:8080 pnpm dev`. Der Dev-Server leitet `/api`
  weiter, CORS ist dann unnötig.
- Tests: Vitest in zwei Projekten (`unit` in Node, `browser` in Chromium), Playwright-E2E auf
  Port 9010 mit `@msw/playwright`, JUnit im Backend mit 86 Orakel-Fällen auf H2 und PostgreSQL 18.
- Repository-Regeln: Bibliothek importiert nie aus `apps/` oder dem Mock-Backend (Ausnahme
  Zeitbereiche), keine hartcodierten UI-Texte, das Mock-Backend ist die Spezifikation des
  REST-Vertrags, Conventional Commits.

## Betroffene Wiki-Seiten

[Übersicht](../uebersicht.md), [Dashboard-Bibliothek](../entitaeten/dashboard-bibliothek.md),
[Mock-Backend](../entitaeten/mock-backend.md), [Demo-App](../entitaeten/demo-app.md),
[Spring-Boot-Backend](../entitaeten/spring-boot-backend.md),
[Abhängigkeitsregeln](../konzepte/abhaengigkeitsregeln.md),
[Determinismus](../konzepte/determinismus.md),
[Entwicklungsumgebung](../konzepte/entwicklungsumgebung.md),
[Teststrategie](../konzepte/teststrategie.md)
