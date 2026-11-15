---
typ: konzept
quellen:
  - README.md (Repository rules)
  - docs/developer-guide/02-architektur.md (2.1, 2.7)
  - docs/DECISIONS.md (ADR-003, ADR-007)
  - pnpm-workspace.yaml
  - eslint.config.js
aktualisiert: 2026-11-15
tags: [architektur, regeln, eslint]
---

# Abhängigkeitsregeln

Welche Teile des Monorepos voneinander abhängen dürfen. Die Regeln halten die Bibliothek
veröffentlichbar und die Backends austauschbar. ESLint erzwingt sie (`no-restricted-imports`,
ADR-003).

```mermaid
flowchart LR
  demo[apps/demo] --> lib[Bibliothek]
  demo --> mock[Mock-Backend]
  lib -. nur shared/time-range .-> mock
  mock -. nur Typen .-> lib
  java[Java-Backend] -. nur REST-Vertrag, Fixtures .- mock
```

## Regeln

| Regel                                                                          | Grund                                                                           |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Bibliothek importiert nie aus `apps/` oder dem Mock-Backend                    | sie wird allein veröffentlicht                                                  |
| Ausnahme: `@jentsch/mock-backend/shared/time-range`, beim Build eingebettet    | Vorschau und Server rechnen garantiert gleich ([Zeitbereiche](zeitbereiche.md)) |
| Mock-Backend nutzt Vertragstypen der Bibliothek nur per `export type`          | sonst entstünde ein Paketzyklus (ADR-007)                                       |
| `grid-layout-plus` nur in `DashboardGrid.vue`, ECharts nur in `viz/echarts.ts` | Fremdbibliotheken gekapselt und austauschbar                                    |
| Keine hartcodierten UI-Texte, alles über i18n `qd.*`                           | Mehrsprachigkeit; ESLint-Regel `@intlify/vue-i18n/no-raw-text`                  |
| Java-Backend ohne Code-Abhängigkeit zu den JavaScript-Paketen                  | Verbindung nur über REST-Vertrag und exportierte Fixtures                       |
| Vertragsänderungen: Mock-Backend → Fixture-Export → Java-Backend               | das Mock-Backend ist die Spezifikation                                          |

## Frontends der Beispiel-Hosts

Seit 2026-11-15 gehören Frontends unter `backend/examples/*/frontend` zum pnpm-Workspace
([pnpm-workspace.yaml](../../pnpm-workspace.yaml)). Bisher ist das eines: das Frontend von
[plain-spring-host](../entitaeten/plain-spring-host.md). Es steht zur Bibliothek wie die Demo: Es
importiert `@jentsch/quasar-dashboard`, die Bibliothek importiert nichts von ihm. Das Mock-Backend
nutzt es nicht, weil es gegen das echte Java-Backend läuft.

ESLint ignoriert `backend/` weiterhin, nimmt aber diese Frontends wieder auf. Die Muster dafür
stehen am Anfang der Ignore-Liste, damit die späteren Muster (`node_modules`, `dist`, `.quasar`)
auch in den Frontends gelten ([eslint.config.js](../../eslint.config.js)).

## Siehe auch

- [Dashboard-Bibliothek](../entitaeten/dashboard-bibliothek.md)
- [Mock-Backend](../entitaeten/mock-backend.md)
- [Orakel-Tests](orakel-tests.md)
