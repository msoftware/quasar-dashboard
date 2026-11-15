---
typ: konzept
quellen:
  - README.md (Tests)
  - docs/DECISIONS.md (ADR-010, ADR-011, ADR-020, ADR-022)
  - docs/backend-handbuch/09-testen.md
  - docs/manueller-testplan.md
  - docs/integration-bestehende-anwendung.md (11)
  - .github/workflows/ci.yml
  - .github/workflows/e2e.yml
aktualisiert: 2026-11-15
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
| Beispiel-Hosts    | JUnit, Vitest, Playwright        | echter Server, nichts gemockt      | die Nahtstellen zwischen Host und Bibliothek, siehe unten       |

Der [manuelle Testplan](../../docs/manueller-testplan.md) ergänzt die automatischen Ebenen. Er wurde
im Oktober 2026 zweimal vollständig ausgeführt
([Testlauf 2026-10](../analysen/manueller-testlauf-2026-10.md)). Jeder dabei gefundene Fehler bekam
einen automatischen Test, der am alten Code scheitert.

## Beispiel-Hosts als Tests der Nahtstellen

Die Beispielanwendungen prüfen, was die Tests der Bibliothek nicht sehen können: das Zusammenspiel
mit einem Host. Beide bauen gegen den aktuellen Quellcode der Bibliothek (BE-21).

| Host                                                    | Tests                                                 | Besonderheit                                                                       |
| ------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [Reporting-Service](../entitaeten/reporting-service.md) | 16 im Backend                                         | Spring Boot, Rechte je Dataset                                                     |
| [plain-spring-host](../entitaeten/plain-spring-host.md) | 58 im Backend (JUnit 4), 25 Unit (Vitest), 35 Browser | ohne Spring Boot; die 17 HTTP-Fälle laufen auf H2 und auf eingebettetem PostgreSQL |

Die Browser-Tests von `plain-spring-host` sind die einzigen im Repository, die Frontend **und**
Java-Backend zusammen prüfen: Playwright gegen den echten Jetty auf Port 18090, ohne MSW. Sie decken
Anmeldung, Rechte je Rolle, die Zahlen der Reporting-Tabelle in den Charts, Filter, CSV, den
Chart-Builder, veraltete Stände (409) und eine auf dem Server beendete Sitzung ab
([Anleitung, 11](../../docs/integration-bestehende-anwendung.md)). Die E2E-Tests der Demo laufen
dagegen gegen die Mock-Handler (ADR-010).

Der wichtigste Einzelfall ist `theDashboardShowsWhatTheApplicationComputes`: Die Zahl im Dashboard
ist die Zahl einer QueryDSL-Abfrage auf den Entities der Anwendung.

## Bemerkenswerte Entscheidungen

- Jede Testklasse von `plain-spring-host` bekommt eine eigene H2-Datenbank im Speicher, damit die
  Klassen in einem Prozess nicht die Daten der anderen sehen. Den Neustart auf derselben Datenbank
  prüfen `RestartOnPostgresTest` und `RestartOnH2Test`; auf H2 gelingt er erst mit
  `LowerCaseH2Database` ([Bekannte Probleme, P-06](../analysen/bekannte-probleme.md)).
- Die Browser-Tests von `plain-spring-host` laufen mit einem Worker und räumen vor jedem Test alle
  Charts und Dashboards über die REST-API ab, weil sie sich einen Server teilen.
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
| `ci.yml`, `backend`     | Push auf `main`, PR   | `./gradlew build` und die Builds beider Beispielanwendungen (Ubuntu, JDK 21)                    |
| `e2e.yml`, `e2e`        | nachts, auf Abruf     | Playwright gegen die Demo (Windows)                                                             |
| `e2e.yml`, `host-e2e`   | nachts, auf Abruf     | Playwright gegen `plain-spring-host`: baut Frontend und Backend (Windows, JDK 21)               |
| `dependency-review.yml` | PR                    | neue Abhängigkeiten mit bekannten Schwachstellen (ab „high“)                                    |
| Dependabot              | wöchentlich/monatlich | Updates für npm, Gradle (beide Builds) und GitHub Actions                                       |

Windows, weil die Screenshot-Baselines dort entstehen (ADR-022). Der Fixture-Abgleich exportiert die
Orakel-Fälle neu und bricht ab, wenn sie vom Stand im Repository abweichen
([Orakel-Tests](orakel-tests.md)). Anlass war das [Code-Review 2026-10](../analysen/code-review-2026-10.md).

Der Job `frontend` erfasst seit 2026-11-15 auch das Frontend von `plain-spring-host`: Es ist ein
Workspace-Paket, also laufen `pnpm lint`, `pnpm typecheck` und `pnpm test` (`pnpm -r`) dort mit.

**Offen:** Der Job `host-e2e` ist noch nie auf GitHub gelaufen (Stand 2026-11-15).

## Backend in Zahlen

Stand 2026-11-15: 530 Tests, davon 86 Orakel-Fälle je Datenbank, dazu 16 im Reporting-Service und
58 in `plain-spring-host`. Abdeckung der Bibliothek 99,9 %
der Anweisungen und 99 % der Zweige. Der Build bricht unter 90 % Zeilen- oder 80 % Zweigabdeckung
ab ([Kap. 9](../../docs/backend-handbuch/09-testen.md), Commits `3cdddde`, `409349c`, `967a628`).

Frontend: 179 Unit- und 88 Browser-Tests, Mock-Backend 79 Tests, E2E 51 (Stand 2026-11-15; seit
den manuellen Testläufen kamen vier Browser-Tests für `readonly` der Listen hinzu. Fälle der
Testläufe in `robustness.browser.test.ts`, Block „manual test run 2026-10“).

## Siehe auch

- [Orakel-Tests](orakel-tests.md)
- [Manueller Testlauf 2026-10](../analysen/manueller-testlauf-2026-10.md)
- [Determinismus](determinismus.md)
- [plain-spring-host](../entitaeten/plain-spring-host.md)
