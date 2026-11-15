---
typ: entitaet
quellen:
  - README.md
  - docs/DECISIONS.md (ADR-001, ADR-004, ADR-009)
  - apps/demo/quasar.config.ts
aktualisiert: 2026-11-15
tags: [demo, frontend, anwendung]
---

# Demo-App `apps/demo`

Eine Quasar-App (`@quasar/app-vite`), die die Bibliothek so einbindet wie eine echte Host-Anwendung.
Sie ist zugleich die Umgebung der E2E-Tests und der Screenshots des Benutzerhandbuchs.

Die Demo kennt keine Anmeldung und keine Rollen. Einen Host mit Anmeldung, Rollen und eingebetteten
Charts in einer Bestandsseite zeigt das Frontend von [plain-spring-host](plain-spring-host.md).

## Routen

`/datasets`, `/datasets/:id`, `/charts`, `/explore?chart=…|dataset=…`, `/dashboards`,
`/dashboards/:idOrSlug` (`?edit=1` für den Bearbeitungsmodus) und `/playground` mit allen Viz-Typen
auf Fixture-Daten ([README](../../README.md)).

## Betriebsarten

| Modus  | Start                                                                  | API                                         |
| ------ | ---------------------------------------------------------------------- | ------------------------------------------- |
| Mock   | `pnpm dev`                                                             | MSW im Browser, Daten in `localStorage`     |
| Proxy  | `VITE_MOCK_API=false QD_API_PROXY=http://localhost:8080 pnpm dev`      | Dev-Server leitet `/api` ans Backend weiter |
| Direkt | `VITE_MOCK_API=false VITE_API_BASE_URL=http://localhost:8080 pnpm dev` | Browser ruft das Backend direkt, CORS nötig |

Details und Stolperfallen: [Entwicklungsumgebung](../konzepte/entwicklungsumgebung.md).

## Besonderheiten

- Die Demo wurde von JavaScript auf TypeScript umgestellt (ADR-001) und lädt `.env`-Dateien selbst,
  weil Quasar v3 nur `QCLI_*` und `.env` liest (ADR-004).
- Sie setzt die Option `now` aus `VITE_QD_NOW`, damit die Zeitbereichsvorschau zum Backend passt
  (ADR-009, [Determinismus](../konzepte/determinismus.md)).
- Sie liefert die Dark-Mode-Farben, die die Bibliothek der Host-App überlässt (ADR-019), und merkt
  sich den Dunkelmodus wie die Sprache im `localStorage` (Boot-Datei `dark`, Reihenfolge
  `i18n` → `dark` → `msw` → `dashboard`, [quasar.config.ts](../../apps/demo/quasar.config.ts)).

## Siehe auch

- [Dashboard-Bibliothek](dashboard-bibliothek.md)
- [Mock-Backend](mock-backend.md)
- [plain-spring-host](plain-spring-host.md)
- [Teststrategie](../konzepte/teststrategie.md)
