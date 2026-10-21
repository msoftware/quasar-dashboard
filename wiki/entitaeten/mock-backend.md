---
typ: entitaet
quellen:
  - README.md
  - docs/DECISIONS.md (ADR-007, ADR-008, ADR-010)
  - docs/backend-handbuch/01-ueberblick.md (1.7)
  - packages/mock-backend/src
aktualisiert: 2026-10-21
tags: [mock-backend, spezifikation, paket]
---

# Mock-Backend `@jentsch/mock-backend`

Ein privates Paket, das die REST-API vollständig in TypeScript nachbildet: MSW-Handler, eine
geseedete In-Memory-Datenbank und eine Query-Engine. Es ist die **ausführbare Spezifikation** des
REST-Vertrags. Ordner: `packages/mock-backend`.

## Aufbau

| Pfad                                                 | Inhalt                                                                       |
| ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| `src/handlers/`                                      | MSW-Handler je Ressource: databases, datasets, charts, dashboards, chartData |
| `src/engine/`                                        | Query-Engine (Filter, Zeitraster, Aggregation, Series-Limit, Sortierung)     |
| `src/db/`                                            | In-Memory-Datenbank und Seed (`seed.ts`)                                     |
| `src/shared/time-range.ts`                           | Zeitbereichs-Grammatik, die auch die Bibliothek einbettet                    |
| `src/browser.ts`, `src/node.ts`, `src/playwright.ts` | Einstiege für Browser-Worker, Node-Tests und E2E                             |
| `src/contract.ts`                                    | reicht die Vertragstypen der Bibliothek **nur als Typen** weiter (ADR-007)   |

## Einsatzorte

- **Demo im Mock-Modus** (`VITE_MOCK_API=true`): der Service-Worker beantwortet alle `/api/v1`-Anfragen
  im Browser, Änderungen liegen in `localStorage`.
- **Unit- und Komponententests** der Bibliothek (`msw/node` bzw. Worker im Browser).
- **E2E-Tests**: `@msw/playwright` beantwortet Anfragen im Node-Prozess mit einer frischen DB je
  Test (ADR-010).
- **Orakel für das Java-Backend**: `export:backend-fixtures` exportiert Beispieldaten und 86
  Abfragefälle samt Ergebnis nach `backend/`.

## Festgelegte Semantik

ADR-008 legt fest, was das SRS offenließ, unter anderem Zeitbereichs-Anker, `SEED_NOW`, Series-Limit,
NULL-Sortierung, Extra-Filter und `result_type`. Details auf den Seiten
[Zeitbereiche](../konzepte/zeitbereiche.md) und [Query-Engine](../konzepte/query-engine.md).

## Regel für Vertragsänderungen

Erst das Mock-Backend ändern, dann die Fixtures exportieren, dann das Spring-Boot-Backend anpassen,
bis `./gradlew build` grün ist ([README](../../README.md)).

## Siehe auch

- [Orakel-Tests](../konzepte/orakel-tests.md)
- [Spring-Boot-Backend](spring-boot-backend.md)
- [Determinismus](../konzepte/determinismus.md)
