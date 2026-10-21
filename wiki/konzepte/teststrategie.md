---
typ: konzept
quellen:
  - README.md (Tests)
  - docs/DECISIONS.md (ADR-010, ADR-011, ADR-020, ADR-022)
  - docs/backend-handbuch/09-testen.md
aktualisiert: 2026-10-21
tags: [tests, qualitaet]
---

# Teststrategie

Welche Testarten es gibt, wo sie laufen und was sie absichern. Alle Ergebnisse landen in
`test-results/` (Frontend) bzw. `backend/*/build/reports/` (Backend).

## Überblick

| Ebene             | Werkzeug                         | Umgebung                           | Sichert ab                                                      |
| ----------------- | -------------------------------- | ---------------------------------- | --------------------------------------------------------------- |
| Unit (Bibliothek) | Vitest-Projekt `unit`            | Node, `msw/node`                   | API-Client, Stores, reine Viz-Funktionen, Utils                 |
| Komponenten       | Vitest-Projekt `browser`         | Chromium, MSW-Worker               | Komponenten, Screenshot-Baselines aller Viz-Typen (hell/dunkel) |
| E2E               | Playwright mit `@msw/playwright` | Demo auf Port 9010                 | E-01 … E-20, axe-Prüfungen, visuelle Regression, NFR-4-Timing   |
| Backend           | JUnit 5, MockMvc                 | H2 und eingebettetes PostgreSQL 18 | jeden Endpunkt, Zeitbereiche, SQL-Erzeugung, 86 Orakel-Fälle    |

## Bemerkenswerte Entscheidungen

- E2E nutzt einen eigenen Port, weil Playwright sonst einen laufenden `pnpm dev` im Mock-Modus
  wiederverwenden würde, dessen Service-Worker die Netzwerk-Fixture aushebelt (ADR-022).
- Jeder E2E-Test bekommt eine frische Mock-DB im Node-Prozess und kann deren Zustand direkt prüfen
  (ADR-010).
- Die NFR-4-Messung wärmt erst alle Viz-Typen auf und navigiert dann in der App, weil der
  Dev-Server unbundelt ist (ADR-020).
- Screenshot-Baselines gibt es nur für Windows/Chromium; Firefox und WebKit laufen optional ohne
  Screenshots (ADR-022).

## Backend in Zahlen

Stand 2026-10-21: 503 Tests, davon 86 Orakel-Fälle je Datenbank. Abdeckung der Bibliothek 99,9 %
der Anweisungen und 99 % der Zweige. Der Build bricht unter 90 % Zeilen- oder 80 % Zweigabdeckung
ab ([Kap. 9](../../docs/backend-handbuch/09-testen.md), Commits `3cdddde`, `409349c`).

## Siehe auch

- [Orakel-Tests](orakel-tests.md)
- [Determinismus](determinismus.md)
