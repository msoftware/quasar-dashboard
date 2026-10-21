# 1. Schnellstart

In diesem Kapitel bindest du die Bibliothek in eine bestehende Quasar-App (`@quasar/app-vite`) ein
und erstellst die typischen Seiten: Datasets, Charts, Chart-Builder, Dashboards.

## 1.1 Voraussetzungen

| Abhängigkeit     | Version    | Hinweis                                                           |
| ---------------- | ---------- | ----------------------------------------------------------------- |
| Node.js          | ≥ 22       |                                                                   |
| `vue`            | `^3.5`     | Peer                                                              |
| `quasar`         | `^2.17`    | Peer; Plugins **Notify, Dialog, Loading, Dark** müssen aktiv sein |
| `pinia`          | `>=2.2 <5` | Peer; die Bibliothek nutzt **die Pinia-Instanz der App**          |
| `vue-i18n`       | `>=10 <12` | Peer; Composition-Modus (`legacy: false`)                         |
| `echarts`        | `^6`       | Peer; Module werden tree-shaken registriert                       |
| `vue-router`     | `>=4 <6`   | optional; für Leave-Guard und URL-Filterzustand                   |
| `@quasar/extras` | –          | Material Icons und Roboto-Font                                    |

`vue-echarts`, `grid-layout-plus`, `markdown-it` und `dompurify` sind reguläre Abhängigkeiten der
Bibliothek und werden automatisch installiert.

## 1.2 Installation

```bash
pnpm add @jentsch/quasar-dashboard echarts pinia vue-i18n
```

Innerhalb dieses Monorepos ist das Paket als Workspace-Abhängigkeit eingebunden
(`"@jentsch/quasar-dashboard": "workspace:*"`).

## 1.3 Quasar konfigurieren

`quasar.config.ts`:

```ts
export default defineConfig(() => ({
  // Reihenfolge ist wichtig: i18n muss vor dem Dashboard-Plugin installiert sein
  boot: ['i18n', 'dashboard'],
  extras: ['roboto-font', 'material-icons'],
  framework: {
    plugins: ['Notify', 'Dialog', 'Loading', 'Dark'],
  },
}))
```

Pinia richtet Quasar über `src/stores/index.ts` ein:

```ts
// src/stores/index.ts
import { defineStore } from '#q-app'
import { createPinia } from 'pinia'

export default defineStore(() => createPinia())
```

## 1.4 Boot-Dateien

### i18n

Die Bibliothek bringt ihre Texte (Deutsch und Englisch) unter dem Namensraum `qd` mit und fügt sie in
die vue-i18n-Instanz der App ein. Die App muss vue-i18n daher **vor** dem Plugin installieren:

```ts
// src/boot/i18n.ts
import { defineBoot } from '#q-app'
import { createI18n } from 'vue-i18n'
import de from '@/i18n/de'
import en from '@/i18n/en'

export const i18n = createI18n({
  legacy: false, // Composition-Modus ist Pflicht
  locale: 'de',
  fallbackLocale: 'en',
  messages: { de, en },
})

export default defineBoot(({ app }) => {
  app.use(i18n)
})
```

> Hat die App kein vue-i18n, übergib dem Plugin `locale: 'de' | 'en'`. Es legt dann eine eigene
> Instanz an. Fehlt beides, bricht die Installation mit einer erklärenden Fehlermeldung ab.

### Dashboard-Plugin

```ts
// src/boot/dashboard.ts
import { defineBoot } from '#q-app'
import { createQuasarDashboard } from '@jentsch/quasar-dashboard'
import '@jentsch/quasar-dashboard/style.css'

export default defineBoot(({ app }) => {
  app.use(
    createQuasarDashboard({
      baseUrl: import.meta.env.VITE_API_BASE_URL ?? '', // '' = gleicher Origin
    }),
  )
})
```

`style.css` enthält alle Stile der Bibliothek (globale `.qd-*`-Klassen und Komponentenstile) und muss
genau einmal importiert werden. Alle Optionen beschreibt [Kapitel 3](03-konfiguration.md).

## 1.5 Seiten anlegen

Die Seitenkomponenten sind **router-unabhängig**: Sie melden Navigationswünsche über Events, und die
App entscheidet über Routen. Das Plugin registriert sie global (`registerGlobalComponents: true`);
alternativ importierst du sie einzeln.

### Routen

```ts
// src/router/routes.ts
const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('layouts/MainLayout.vue'),
    children: [
      { path: 'datasets', name: 'datasets', component: () => import('pages/DatasetsPage.vue') },
      { path: 'datasets/:id', name: 'dataset', component: () => import('pages/DatasetPage.vue') },
      { path: 'charts', name: 'charts', component: () => import('pages/ChartsPage.vue') },
      { path: 'explore', name: 'explore', component: () => import('pages/ExplorePage.vue') },
      {
        path: 'dashboards',
        name: 'dashboards',
        component: () => import('pages/DashboardsPage.vue'),
      },
      {
        path: 'dashboards/:idOrSlug',
        name: 'dashboard',
        component: () => import('pages/DashboardPage.vue'),
      },
    ],
  },
]
```

### Datasets

```vue
<!-- pages/DatasetsPage.vue -->
<template>
  <q-page padding>
    <qd-dataset-browser
      @select="(id) => router.push({ name: 'dataset', params: { id } })"
      @create-chart="(id) => router.push({ name: 'explore', query: { dataset: id } })"
    />
  </q-page>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
const router = useRouter()
</script>
```

```vue
<!-- pages/DatasetPage.vue -->
<template>
  <q-page padding>
    <qd-dataset-preview
      :dataset-id="Number(route.params.id)"
      @create-chart="(id) => router.push({ name: 'explore', query: { dataset: id } })"
    />
  </q-page>
</template>
```

### Charts und Chart-Builder

```vue
<!-- pages/ChartsPage.vue -->
<template>
  <q-page padding>
    <qd-chart-list
      @edit="(id) => router.push({ name: 'explore', query: { chart: id } })"
      @create="router.push({ name: 'explore' })"
    />
  </q-page>
</template>
```

```vue
<!-- pages/ExplorePage.vue -->
<template>
  <q-page padding class="explore-page">
    <qd-chart-builder :chart-id="chartId" :dataset-id="datasetId" @saved="onSaved" />
  </q-page>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Chart } from '@jentsch/quasar-dashboard'

const route = useRoute()
const router = useRouter()
const toId = (v: unknown) => (typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : null)
const chartId = computed(() => toId(route.query.chart))
const datasetId = computed(() => toId(route.query.dataset))

// nach "Speichern als" die URL auf den neuen Chart setzen
function onSaved(chart: Chart): void {
  if (chart.id !== chartId.value) void router.replace({ query: { chart: chart.id } })
}
</script>

<style lang="scss">
/* Der Builder füllt die verfügbare Höhe aus */
.explore-page {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 50px); /* Höhe der Kopfzeile abziehen */
  .qd-chart-builder {
    flex: 1 1 auto;
  }
}
</style>
```

> **Wichtig:** `QdChartBuilder` braucht eine feste Höhe. Ohne sie wachsen die Panels mit dem Inhalt,
> und Splitter sowie Scrollbereiche funktionieren nicht wie gedacht.

### Dashboards

```vue
<!-- pages/DashboardsPage.vue -->
<template>
  <q-page padding>
    <qd-dashboard-list
      @open="(d) => open(d, false)"
      @edit="(d) => open(d, true)"
      @created="(d) => open({ id: d.id, slug: d.slug }, true)"
    />
  </q-page>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'

const router = useRouter()
function open(d: { id: number; slug: string | null }, edit: boolean): void {
  void router.push({
    name: 'dashboard',
    params: { idOrSlug: d.slug ?? String(d.id) },
    ...(edit && { query: { edit: '1' } }),
  })
}
</script>
```

```vue
<!-- pages/DashboardPage.vue -->
<template>
  <q-page padding>
    <qd-dashboard
      :key="idOrSlug"
      :dashboard-id="dashboardId"
      :slug="slug"
      :edit="route.query.edit === '1'"
      @open-chart="(id) => router.push({ name: 'explore', query: { chart: id } })"
      @edit-change="onEditChange"
    />
  </q-page>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()
const idOrSlug = computed(() => String(route.params.idOrSlug ?? ''))
const dashboardId = computed(() => (/^\d+$/.test(idOrSlug.value) ? Number(idOrSlug.value) : null))
const slug = computed(() => (dashboardId.value === null ? idOrSlug.value : null))

/** hält ?edit=1 synchron; andere Query-Parameter (z. B. native_filters) bleiben erhalten */
function onEditChange(editing: boolean): void {
  const query = { ...route.query }
  if (editing) query.edit = '1'
  else delete query.edit
  void router.replace({ query })
}
</script>
```

`:key="idOrSlug"` sorgt dafür, dass beim Wechsel zu einem anderen Dashboard eine neue Instanz
entsteht.

## 1.6 Ohne Backend starten: Mock-Modus

Für die Entwicklung kann die API vollständig im Browser simuliert werden. Das Paket
`@jentsch/mock-backend` liefert MSW-Handler mit einem deterministischen Datenbestand (siehe
[Kapitel 12](12-mock-backend.md)). Das Muster aus der Demo-App:

```ts
// src/boot/msw.ts – vor 'dashboard' in quasar.config.ts eintragen
import { defineBoot } from '#q-app'

export default defineBoot(async () => {
  if (String(import.meta.env.VITE_MOCK_API) !== 'true') return
  // dynamischer Import: das Mock-Backend landet nicht im Produktions-Bundle
  const { createMockWorker } = await import('@jentsch/mock-backend/browser')
  const { worker } = createMockWorker({
    latencyMs: 150,
    dbOptions: { persist: { storage: window.localStorage } },
  })
  await worker.start({ serviceWorker: { url: '/mockServiceWorker.js' }, quiet: true })
})
```

Dazu `msw init public` ausführen (legt `public/mockServiceWorker.js` an) und `VITE_MOCK_API=true` in
`.env.development` setzen.

**Mit einem echten Backend:** Das Repository enthält ein Spring-Boot-Backend mit denselben
Beispieldaten. Die Demo-App spricht es über den Proxy des Dev-Servers an
([Backend-Anbindung](11-backend-anbindung.md#spring-boot-backend)):

```bash
cd backend && ./gradlew :quasar-dashboard-backend-demo:bootRun                          # Terminal 1, :8080
cd apps/demo && VITE_MOCK_API=false QD_API_PROXY=http://localhost:8080 pnpm quasar dev   # Terminal 2
```

## 1.7 Einzelne Charts einbetten

Brauchst du kein komplettes Dashboard, sondern nur einen gespeicherten Chart auf einer eigenen Seite,
genügt `QdChartRenderer`:

```vue
<template>
  <div style="height: 320px">
    <qd-chart-renderer :chart-id="7" show-title />
  </div>
</template>
```

Der Renderer lädt Chart und Daten selbst. Details: [Chart-Renderer](04-komponenten/chart-renderer-und-liste.md).

## 1.8 Checkliste

- [ ] Quasar-Plugins `Notify`, `Dialog`, `Loading`, `Dark` aktiv
- [ ] Pinia eingerichtet (`src/stores/index.ts`)
- [ ] vue-i18n (`legacy: false`) **vor** dem Dashboard-Plugin installiert
- [ ] `@jentsch/quasar-dashboard/style.css` importiert
- [ ] `QdChartBuilder` hat eine feste Höhe
- [ ] Farben mit ausreichendem Kontrast konfiguriert (siehe [Theming](10-theming-a11y-i18n.md))
- [ ] Backend erfüllt den [REST-Vertrag](11-backend-anbindung.md) – oder Mock-Modus aktiv

Weiter: [Architektur](02-architektur.md) · [Konfiguration](03-konfiguration.md)
