# Demo app

Quasar app (`@quasar/app-vite` 3) that integrates `@jentsch/quasar-dashboard` like a host application:
boot files `i18n` → `dark` (remembers dark mode) → `msw` → `dashboard`, Quasar plugins Notify/Dialog/Loading/Dark, history router.

```bash
pnpm dev            # from the repository root, or `pnpm --filter demo dev`
pnpm test:e2e       # Playwright (starts the dev server with VITE_MOCK_API=false)
pnpm build:dist     # build against the library's dist (run `pnpm build:lib` first)
```

| Variable            | Description                                                                    |
| ------------------- | ------------------------------------------------------------------------------ |
| `VITE_MOCK_API`     | `true`: the MSW worker answers `/api/v1` in the browser (`.env.development`)   |
| `VITE_API_BASE_URL` | API origin when not mocking (`''` = same origin)                               |
| `VITE_QD_NOW`       | Fixed "now" for time range previews (the mock data ends on 2026-06-30)         |
| `VITE_QD_TEST_MODE` | `true` disables chart animations (`.env.e2e`)                                  |
| `QD_API_PROXY`      | Dev server only: forwards `/api` to this backend, e.g. `http://localhost:8080` |

Against the Spring Boot demo backend (`backend/`), without CORS:

```bash
VITE_MOCK_API=false QD_API_PROXY=http://localhost:8080 pnpm quasar dev
```

In dev mode the library is aliased to its sources (HMR); with `QD_USE_DIST=true` the package's `dist`
is used. See the [root README](../../README.md) for the test setup.
