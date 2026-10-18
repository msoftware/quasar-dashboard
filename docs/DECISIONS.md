# Architecture Decision Records (short form)

Deviations from / clarifications of the SRS. Format: context → decision → consequence.

## ADR-001 Boilerplate is JavaScript, converted to TypeScript

- **Context:** The SRS assumes a `pnpm create quasar` boilerplate with TypeScript. The provided one is JavaScript
  (`quasar.config.js`, `jsconfig.json`, JS router) and has no Pinia store.
- **Decision:** After the mandated `git mv` to `apps/demo/`, the demo was converted to TS (`quasar.config.ts`,
  `tsconfig.json` extending `.quasar/tsconfig.json`, `build.typescript.strict: true`), and `src/stores/index.ts`
  (Pinia) was added. Boot files use `#q-app` (app-vite v3 API) instead of the older `#q-app/wrappers`.
- **Consequence:** `vue-tsc` type-checks the demo like the packages.

## ADR-002 Tool/library versions (verified with `pnpm view`, 2026-10-18)

| Package                                                         | SRS                    | Chosen                         | Reason                                                                                                                              |
| --------------------------------------------------------------- | ---------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `typescript`                                                    | ^5.9                   | `~5.9.3`                       | `typescript-eslint@8.71` peer is `<6.1`; TS 7 excluded by SRS.                                                                      |
| `msw`                                                           | ^2.10 (3 allowed)      | `^3.0.3`                       | `@msw/playwright@0.7.0` has peer `msw >= 3`. Handler API (`http`, `HttpResponse`, `delay`, `setupWorker`, `setupServer`) unchanged. |
| `vitest` / `@vitest/browser-playwright` / `@vitest/coverage-v8` | ^4.1 or ^5             | `5.0.5` (exact, same version)  | Latest; browser provider must match exactly.                                                                                        |
| `vitest-browser-vue`                                            | ^3                     | `^3.1.0`                       | peer `vitest ^4 \|\| ^5`.                                                                                                           |
| `pinia`                                                         | version of boilerplate | `^4.1.0` + `@vue/devtools-api` | Boilerplate ships none; `@quasar/app-vite@3.10` supports `^2 \|\| ^3 \|\| ^4`.                                                      |
| `vue-router`                                                    | ^4 (peer)              | `^5.0.6` (demo), peer `>=4 <6` | Boilerplate ships v5 (app-vite 3 requires `>= 5`). Library peer range widened accordingly.                                          |
| `vite`                                                          | as demo                | `^8.3.4`                       | Same major as `@quasar/app-vite@3.10.3` (rolldown based).                                                                           |
| `eslint`                                                        | from boilerplate       | `^10`                          | Boilerplate. `typescript-eslint` and `@intlify/eslint-plugin-vue-i18n@4.5` support ESLint 10.                                       |

## ADR-003 Root ESLint config without `@quasar/app-vite/eslint`

- **Context:** The boilerplate ESLint config imported `@quasar/app-vite/eslint`, which only exists inside `apps/demo`.
- **Decision:** One root flat config (`eslint.config.js`) for the whole workspace: `@eslint/js`, `typescript-eslint`,
  `eslint-plugin-vue` (`flat/recommended`), `@intlify/vue-i18n/no-raw-text: error` for library components,
  `no-restricted-imports` for `grid-layout-plus`/`echarts`/mock backend in the library, Prettier skip-formatting.
  Ignores formerly provided by the Quasar plugin (`.quasar`, `dist`, …) are listed explicitly.

## ADR-004 Quasar v3 environment variables

- **Context:** `@quasar/app-vite` v3 exposes only `QCLI_*` variables by default and only reads `.env` / `.env.local`
  (no automatic `.env.<mode>` files).
- **Decision:** `build.env.clientPrefix = 'VITE_'`; `build.env.file` loads `.env.development` in dev and `.env.e2e`
  when `QD_ENV=e2e`. Process environment variables override file values (Playwright `webServer.env`).

## ADR-005 Prettier style

- The boilerplate's Prettier config (`semi: false`, `singleQuote`, `printWidth: 100`) is kept for the whole workspace;
  the SRS code snippets (with semicolons) are illustrative only.
