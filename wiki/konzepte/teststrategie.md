---
typ: konzept
quellen:
  - README.md (Tests)
  - docs/DECISIONS.md (ADR-010, ADR-011, ADR-020, ADR-022)
  - docs/backend-handbuch/09-testen.md
  - docs/manueller-testplan.md
aktualisiert: 2026-10-25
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
| Manuell           | Testplan, 443 Fälle              | Demo gegen ein Backend             | Bedienung, Darstellung, Barrierefreiheit, Zusammenspiel         |

Der [manuelle Testplan](../../docs/manueller-testplan.md) ergänzt die automatischen Ebenen. Er wurde
im Oktober 2026 zweimal vollständig ausgeführt
([Testlauf 2026-10](../analysen/manueller-testlauf-2026-10.md)). Jeder dabei gefundene Fehler bekam
einen automatischen Test, der am alten Code scheitert.

## Bemerkenswerte Entscheidungen

- E2E nutzt einen eigenen Port, weil Playwright sonst einen laufenden `pnpm dev` im Mock-Modus
  wiederverwenden würde, dessen Service-Worker die Netzwerk-Fixture aushebelt (ADR-022).
- Jeder E2E-Test bekommt eine frische Mock-DB im Node-Prozess und kann deren Zustand direkt prüfen
  (ADR-010).
- Die NFR-4-Messung wärmt erst alle Viz-Typen auf und navigiert dann in der App, weil der
  Dev-Server unbundelt ist (ADR-020).
- Screenshot-Baselines gibt es nur für Windows/Chromium; Firefox und WebKit laufen optional ohne
  Screenshots (ADR-022).

## CI

Seit 2026-10-22 laufen die Prüfungen in GitHub Actions ([ci.yml](../../.github/workflows/ci.yml)):

| Workflow                | Wann                  | Inhalt                                                                                          |
| ----------------------- | --------------------- | ----------------------------------------------------------------------------------------------- |
| `ci.yml`, `frontend`    | Push auf `main`, PR   | Lint, Typecheck, Format, Unit- und Browser-Tests, Fixture-Abgleich, Build, Size-Check (Windows) |
| `ci.yml`, `backend`     | Push auf `main`, PR   | `./gradlew build` und der Build der Beispielanwendung (Ubuntu, JDK 21)                          |
| `e2e.yml`               | nachts, auf Abruf     | Playwright gegen die Demo (Windows)                                                             |
| `dependency-review.yml` | PR                    | neue Abhängigkeiten mit bekannten Schwachstellen (ab „high“)                                    |
| Dependabot              | wöchentlich/monatlich | Updates für npm, Gradle (beide Builds) und GitHub Actions                                       |

Windows, weil die Screenshot-Baselines dort entstehen (ADR-022). Der Fixture-Abgleich exportiert die
Orakel-Fälle neu und bricht ab, wenn sie vom Stand im Repository abweichen
([Orakel-Tests](orakel-tests.md)). Anlass war das [Code-Review 2026-10](../analysen/code-review-2026-10.md).

## Backend in Zahlen

Stand 2026-10-22: 528 Tests, davon 86 Orakel-Fälle je Datenbank, dazu 16 in der Beispielanwendung. Abdeckung der Bibliothek 99,9 %
der Anweisungen und 99 % der Zweige. Der Build bricht unter 90 % Zeilen- oder 80 % Zweigabdeckung
ab ([Kap. 9](../../docs/backend-handbuch/09-testen.md), Commits `3cdddde`, `409349c`, `967a628`).

Frontend: 179 Unit- und 84 Browser-Tests, Mock-Backend 79 Tests, E2E 51 (Stand 2026-10-25, nach
den manuellen Testläufen; Fälle in `robustness.browser.test.ts`, Block „manual test run 2026-10“).

## Siehe auch

- [Orakel-Tests](orakel-tests.md)
- [Manueller Testlauf 2026-10](../analysen/manueller-testlauf-2026-10.md)
- [Determinismus](determinismus.md)
