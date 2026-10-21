# 13. Testing

## Überblick

| Ebene                 | Werkzeug                                              | Ort                                                  | Inhalt                                                        |
| --------------------- | ----------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------- |
| Unit (Node)           | Vitest + `msw/node`                                   | `packages/*/test/unit`, `packages/mock-backend/test` | reine Funktionen, Stores, API-Client, Query-Engine            |
| Komponenten (Browser) | Vitest Browser Mode (Chromium) + `vitest-browser-vue` | `packages/dashboard/test/browser`                    | Komponenten gegen MSW-Worker, Screenshot-Vergleiche           |
| E2E                   | Playwright + `@msw/playwright` + axe                  | `apps/demo/e2e`                                      | Nutzerabläufe in der Demo-App, Barrierefreiheit, Performance  |
| Backend (Java)        | JUnit 5 + MockMvc, H2 und eingebettetes PostgreSQL    | `backend/*/src/test`                                 | REST-API, Query-Engine, Orakel-Vergleich mit dem Mock-Backend |

```bash
pnpm test               # Unit + Browser aller Pakete
pnpm test:unit          # nur Unit
pnpm test:browser       # nur Browser-Komponententests
pnpm test:coverage      # mit v8-Coverage und Schwellwerten
pnpm test:e2e           # Playwright (startet eigenen Dev-Server auf Port 9010)
QD_E2E_ALL_BROWSERS=true pnpm test:e2e   # zusätzlich Firefox und WebKit
```

Berichte, Coverage und Screenshots landen in `test-results/`.

Die Java-Tests laufen mit Gradle und nicht über `pnpm test`:

```bash
cd backend && ./gradlew build   # alle Tests auf H2 und PostgreSQL, Abdeckungsprüfung
```

Aufbau, Orakel-Tests und Tests in Host-Anwendungen beschreibt das
[Backend-Handbuch, Kapitel 9](../backend-handbuch/09-testen.md).

## Unit-Tests

Setup `packages/dashboard/test/setup/node.ts`: MSW-Server mit frischer Mock-DB je Test.
`test/unit/helpers.ts` stellt `createTestContext()` bereit. Es erzeugt Vue-App, Pinia und die API wie
das Plugin, damit Stores ohne Komponenten testbar sind:

```ts
import { beforeEach, expect, it } from 'vitest'
import { useChartStore } from '../../src/stores'
import { createTestContext } from './helpers'

beforeEach(() => createTestContext())

it('dupliziert einen Chart', async () => {
  const store = useChartStore()
  const copy = await store.duplicate(1)
  expect(copy.slice_name).toMatch(/\(2\)$/)
})
```

Reine Viz-Funktionen testet man mit Snapshot und gezielten Erwartungen (`test/unit/viz-types.test.ts`,
`viz-edge-cases.test.ts`). Ergebnisse liefert die echte Engine (`executeQuery`) oder ein synthetisches
`QueryResult`.

## Browser-Komponententests

Setup `test/setup/browser.ts`:

- Pro Mount werden Quasar (mit Notify/Dialog/Loading/Dark), eine **frische Pinia**, vue-i18n (`de`) und
  das Dashboard-Plugin (`testMode: true`, feste Uhr) installiert.
- Nach **jedem** Test entsteht ein Screenshot in `test-results/vitest-screenshots/`.
- Die Fixture in `test/browser/fixtures.ts` startet einen MSW-Worker und setzt die DB nach jedem Test
  zurück. Nicht behandelte `/api/`-Requests lassen den Test scheitern.

```ts
import { render } from 'vitest-browser-vue'
import { page } from 'vitest/browser'
import { serverError } from '@jentsch/mock-backend/scenarios'
import QdDashboard from '../../src/components/dashboard/QdDashboard.vue'
import { expect, test } from './fixtures'
import { sized } from './helpers'

test('Fehlerkarte mit Retry', async ({ worker }) => {
  worker.use(serverError('/api/v1/chart/data', { once: true }))
  await render(sized(QdDashboard, 1280, 900), { props: { dashboardId: 2, syncUrl: false } })
  await page.getByTestId('qd-chart-error').first().getByTestId('qd-retry').click()
  await expect
    .poll(() => document.querySelectorAll('[data-testid="qd-chart-error"]').length)
    .toBe(0)
})
```

Helfer in `test/browser/helpers.ts`:

| Helfer                               | Zweck                                                        |
| ------------------------------------ | ------------------------------------------------------------ |
| `sized(Component, w, h)`             | Komponente in feste Größe einbetten (stabile Screenshots)    |
| `fixtureResults(params)`             | Ergebnisse einer Konfiguration mit der Mock-Engine berechnen |
| `chartParams(id)`, `datasetById(id)` | Seed-Daten                                                   |
| `settle(ms)`                         | warten, bis Fonts und Charts fertig sind                     |
| `setDark(bool)`                      | Dark Mode umschalten                                         |
| `textOf(locator)`                    | normalisierter Text                                          |

**Screenshot-Vergleiche:** `await expect(locator).toMatchScreenshot('name')` mit 1 % Toleranz.
Baselines liegen in `test/browser/__screenshots__/`. Neu erzeugen:
`pnpm --filter @jentsch/quasar-dashboard test:update-screenshots`.

> Bei jedem Mount entsteht eine eigene Pinia. Um das Verhalten über einen Routenwechsel zu testen
> (Store überlebt), blende die Komponente innerhalb **einer** App aus und wieder ein (Harness mit
> `v-if`, siehe `dashboard-edit.browser.test.ts`).

## E2E-Tests

`apps/demo/playwright.config.ts`:

- Dev-Server auf Port 9010 (`QD_E2E_PORT`) mit `VITE_MOCK_API=false` und `QD_ENV=e2e`
  (`.env.e2e`: feste Uhr, `testMode`).
- Viewport 1440×900, Locale `de-DE`, Zeitzone UTC, nach jedem Test ein Ganzseiten-Screenshot im
  HTML-Report.
- Die API beantwortet `@msw/playwright` im Node-Prozess (Fixture `network`) mit frischer DB je Test
  (Fixture `db`).

```ts
import { expect, test } from './fixtures'
import { addSavedMetric, runChart, saveChart, selectOption } from './helpers'

test('Balkendiagramm anlegen', async ({ page, db }) => {
  await page.goto('/explore?dataset=1')
  await page.getByTestId('qd-viz-gallery').getByTestId('qd-viz-bar').click()
  await selectOption(page, 'qd-input-x_axis', /region$/)
  await addSavedMetric(page, 'metrics', /Total revenue/)
  await runChart(page, 'bar')
  await saveChart(page, 'Umsatz je Region')
  expect([...db.charts.values()].some((c) => c.slice_name === 'Umsatz je Region')).toBe(true)
})
```

| Helfer (`e2e/helpers.ts`)                          | Zweck                                                       |
| -------------------------------------------------- | ----------------------------------------------------------- |
| `selectOption(page, testId, option, { multiple })` | Quasar-Select über sein Feld öffnen und Option wählen       |
| `addSavedMetric(page, control, /Name/)`            | gespeicherte Metrik hinzufügen                              |
| `addAdhocMetric(page, control, /spalte$/, /AGG/?)` | Ad-hoc-Metrik hinzufügen                                    |
| `runChart(page, vizType)`                          | ausführen und auf die Visualisierung in der Vorschau warten |
| `saveChart(page, name)`                            | als neuen Chart speichern                                   |
| `attachStep(page, testInfo, name)`                 | Screenshot eines Zwischenschritts an den Report hängen      |
| `captureChartData(page)`                           | Request-Bodies von `/chart/data` mitschneiden               |

Weitere Fixture-Option: `test.use({ latencyMs: 150 })` simuliert Latenz.

Spezialtests:

- `a11y.spec.ts`: axe auf allen Hauptseiten, hell und dunkel.
- `screenshots.spec.ts`: `toHaveScreenshot` je Hauptseite.
- `performance.spec.ts`: 12 Charts, erster < 1,5 s, alle < 4 s.

Baselines aktualisieren: `pnpm --filter demo exec playwright test --update-snapshots=all`. Baselines
sind plattformabhängig (unter Windows erzeugt).

## Determinismus

| Quelle von Zufall | Maßnahme                                                                       |
| ----------------- | ------------------------------------------------------------------------------ |
| Datum/Uhrzeit     | Option `now`, Mock-DB mit `SEED_NOW`, Playwright `page.clock` für Auto-Refresh |
| Animationen       | `testMode: true` (ECharts), `animations: 'disabled'` in Playwright             |
| Zeitzone          | UTC (Playwright `timezoneId`, Bibliothek rechnet in UTC)                       |
| Daten             | Seed 42 (mulberry32)                                                           |
| Dynamische Texte  | im Screenshot maskieren (z. B. `qd-last-refreshed`)                            |

## Coverage

`packages/dashboard/vitest.config.ts` erzwingt (NFR-8):

| Bereich                                                                                   | Lines  | Branches |
| ----------------------------------------------------------------------------------------- | ------ | -------- |
| `src/utils/**`, `src/api/**`, `src/stores/**`, `src/viz/*/{buildQuery,transformProps}.ts` | ≥ 80 % | ≥ 80 %   |
| gesamt                                                                                    | ≥ 70 % | ≥ 70 %   |

## Die eigene App testen

- **Unit-Tests eigener Seiten:** Das Plugin mit `fetch: mockFetch` (oder MSW-Handlern) und
  `testMode: true` installieren. Pinia und vue-i18n wie in der App einrichten.
- **E2E:** Die `data-testid`s der Bibliothek sind stabil und für Tests gedacht. Für Quasar-Selects das
  umgebende Feld klicken (siehe `selectOption`).
- **Backend-Verträge:** Antworten des eigenen Backends gegen die Mock-Engine vergleichen
  ([Kapitel 11](11-backend-anbindung.md#gegen-die-referenz-testen)).
