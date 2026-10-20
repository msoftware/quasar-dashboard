# Implementation report – `@jentsch/quasar-dashboard`

Status: **all phases P0–P8 completed**; the Definition of Done of the SRS is met (see the checklist
below). Deviations and design decisions are recorded in [`DECISIONS.md`](DECISIONS.md) (ADR-001 …
ADR-022).

## Definition of Done

| Criterion                                          | Result                                                                                 |
| -------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `pnpm lint`, `pnpm typecheck`, `pnpm format:check` | green                                                                                  |
| `pnpm test` (unit + browser)                       | green: 67 mock-backend + 191 library tests                                             |
| `pnpm test:e2e`                                    | green: 49 tests (Chromium)                                                             |
| Coverage NFR-8                                     | met and enforced as Vitest thresholds (see below)                                      |
| Screenshots in `test-results/`                     | after every browser component test and every E2E test, plus key steps                  |
| Library build                                      | `dist/index.js`, `dist/index.d.ts`, `dist/style.css`, `dist/i18n/{de,en}.js`           |
| `npm pack --dry-run`                               | `dist/**` plus `package.json`/`README.md` (always added by npm)                        |
| Demo builds against `dist`                         | `pnpm build:demo:dist`; smoke-tested in Chromium (all pages render, no console errors) |
| No hard-coded UI texts                             | `@intlify/vue-i18n/no-raw-text` = error; DE/EN typed against one schema                |
| README, CHANGELOG                                  | root README, package README, demo README, `CHANGELOG.md`                               |

## Functional requirements

| Area           | Requirements                                     | Status / evidence                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cross-cutting  | FR-GEN-1 … 5                                     | ✔ skeleton/`qd-loading`, `ApiError` + error cards with retry + `Notify`, empty states, leave guard (router + `beforeunload` + `leave-request`), `AbortController` on change/unmount – C-16, E-15, E-18                                                                                                                                                                                                 |
| Datasets       | FR-DS-1 … 4                                      | ✔ server-side paging/search/sort, preview with columns/metrics/samples, ad-hoc filters + time range, "create chart" – C-19/20, E-01                                                                                                                                                                                                                                                                    |
| Chart builder  | FR-EX-1 … 12                                     | ✔ dataset switch with reset hint, gallery with control transfer, metric editor (saved/ad hoc/custom label, drag reorder, unique labels), group-by, typed filter operators with value autocomplete, time controls incl. picker preview, sorting/limits/series limit, stale marker + Ctrl+Enter, result/query/samples tabs, save/save as/add to dashboard, chart list, validation – C-09 … 14, E-02 … 09 |
| Viz types      | FR-VIZ-TAB, BIG, BAR, LINE, PIE, SCAT, HEAT, PIV | ✔ all eight, `buildQuery`/`transformProps` snapshot tests, light/dark screenshots, created via UI in E2E; pivot totals via extra queries (correct for AVG/COUNT_DISTINCT); table virtual scroll from 500 rows                                                                                                                                                                                          |
| Markdown       | FR-MD-1, 2                                       | ✔ editor with live preview (double click), markdown-it + DOMPurify, safe links – unit + E-19                                                                                                                                                                                                                                                                                                           |
| Dashboard list | FR-DL-1, 2                                       | ✔ cards/table, search, published filter, sort, paging, create/duplicate/delete/publish toggle (optimistic)                                                                                                                                                                                                                                                                                             |
| Dashboard      | FR-DB-1 … 6                                      | ✔ header actions, collapsible filter bar, 12-column grid (stacked below 600 px), drag/resize/keyboard, elements panel (click or drag), undo/redo (≥ 20 steps, Ctrl+Z/Y), properties incl. color scheme override, item menu, lazy loading, max. 6 parallel queries – C-15/16, E-10, unit                                                                                                                |
| Native filters | FR-NF-1 … 5                                      | ✔ configuration dialog (types, scope, cascading, required, defaults), select/range/time/time grain/time column, apply/reset, dataset matching with `rejected_filters`, indicators, required-filter blocking, URL state – C-17, E-11/12                                                                                                                                                                 |
| Auto refresh   | FR-REF-1 … 3                                     | ✔ configurable intervals replacing the defaults, session-only choice, `setTimeout` chain, visibility pause, `force: true`, immune charts, "last updated" – unit (fake timers), C-18, E-13                                                                                                                                                                                                              |
| CSV            | FR-CSV-1, 2                                      | ✔ current query context incl. native filters, BOM, file name pattern – E-14                                                                                                                                                                                                                                                                                                                            |
| Persistence    | FR-PER-1 … 3                                     | ✔ pessimistic CRUD except publish toggle, orphaned chart items, layout validation – unit, E-16                                                                                                                                                                                                                                                                                                         |

## Non-functional requirements

| ID    | Result                                                                                                           |
| ----- | ---------------------------------------------------------------------------------------------------------------- |
| NFR-1 | TS strict incl. `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`; no `any`, no `@ts-ignore`              |
| NFR-2 | lint/typecheck/format green                                                                                      |
| NFR-3 | `dist/index.js` 161 kB gzip (limit 250 kB); `pnpm size-check`                                                    |
| NFR-4 | 12 charts, 150 ms latency: first chart ≈ 0.8 s, all ≈ 1.1 s (E2E, in-page timing, ADR-020); table virtual scroll |
| NFR-5 | vue-echarts disposes instances; timers/observers cleaned up on unmount (unit tests with fake timers)             |
| NFR-6 | one `v-html` (sanitized markdown, ESLint-guarded), no `eval`/`new Function`; HTML in chart tooltips escaped      |
| NFR-7 | Chromium mandatory (green); Firefox and WebKit optional project, also green (147/147)                            |
| NFR-8 | see coverage                                                                                                     |
| NFR-9 | TSDoc on the public API, READMEs, CHANGELOG                                                                      |

## Tests

| Suite                                      | Tests | Notes                                                                                                                                  |
| ------------------------------------------ | ----- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Mock backend (Vitest, Node)                | 67    | time range grammar (U-01…05), query engine (U-06…12), handlers incl. seed snapshot                                                     |
| Library unit (Vitest, Node + msw/node)     | 137   | viz `buildQuery`/`transformProps` (U-13…20), API client (U-21…25), stores (U-26…30), auto refresh, markdown, i18n key parity (U-31…33) |
| Library browser (Vitest browser, Chromium) | 54    | C-01…20 and list/dialog components; 26 `toMatchScreenshot` baselines                                                                   |
| E2E (Playwright, Chromium)                 | 49    | E-01…20, axe on 9 pages × light/dark, 8 page screenshots, NFR-4 timing                                                                 |

### Coverage (v8, library)

| Scope                              | Lines  | Branches | Target |
| ---------------------------------- | ------ | -------- | ------ |
| `utils/`                           | 96.3 % | 86.6 %   | ≥ 80 % |
| `api/`                             | 91.9 % | 85.8 %   | ≥ 80 % |
| `stores/`                          | 99.1 % | 89.6 %   | ≥ 80 % |
| `viz/*/buildQuery\|transformProps` | 99.0 % | 92.3 %   | ≥ 80 % |
| Overall                            | 86.7 % | 77.1 %   | ≥ 70 % |

## Cross-browser

With `QD_E2E_ALL_BROWSERS=true` the whole E2E suite runs in Chromium, Firefox and WebKit:
**147/147 passed** (screenshot comparisons only in Chromium). Two test-side fixes were needed for
Firefox/WebKit: selects are opened via their field instead of the hidden focus target, and the axe
check waits for running CSS transitions after switching to dark mode.

## Known limitations

- The API is Superset-_like_: JSON instead of Rison, JSON objects instead of JSON strings, no auth. A real
  Superset needs an adapter (encapsulated in `api/`).
- Screenshot baselines are platform specific (generated on Windows/Chromium); other platforms must
  regenerate them.
- NFR-4 is measured after a warm-up with in-app navigation, because the dev server's unbundled
  module loading would dominate a cold page load (ADR-020).
- `dist/index.js` bundles the regular dependencies (161 kB gzip, mostly interact.js and markdown-it);
  the dashboard grid and markdown are not split into separate chunks.
- A production build of the demo without `VITE_MOCK_API=true` needs a real backend.
- Seed data is partly German (filter "Zeitraum", "Leeres Dashboard"); data texts are not translated.
- During E2E runs Vite logs benign "ResizeObserver loop completed with undelivered notifications"
  messages (ECharts/grid resizing).
