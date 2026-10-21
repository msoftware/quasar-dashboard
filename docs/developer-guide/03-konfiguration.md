# 3. Konfiguration

## 3.1 `createQuasarDashboard(options)`

```ts
import { createQuasarDashboard, type QuasarDashboardOptions } from '@jentsch/quasar-dashboard'

const options: QuasarDashboardOptions = {
  baseUrl: 'https://bi.example.com',
  apiPrefix: '/api/v1',
  requestTimeoutMs: 30_000,
  defaultRowLimit: 10_000,
  refreshIntervals: [30, 60, 300, 900],
}
app.use(createQuasarDashboard(options))
```

| Option                     | Typ                      | Standard           | Beschreibung                                                                                                                                                                           |
| -------------------------- | ------------------------ | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `baseUrl`                  | `string`                 | – (Pflicht)        | Origin der API, z. B. `https://bi.example.com`. `''` = gleicher Origin. Ein abschließender `/` wird entfernt.                                                                          |
| `apiPrefix`                | `string`                 | `'/api/v1'`        | Pfadpräfix aller Endpunkte. Ergibt zusammen mit `baseUrl` die Basis-URL.                                                                                                               |
| `fetch`                    | `typeof fetch`           | `globalThis.fetch` | Eigene `fetch`-Implementierung. Wird **bei jedem Request** aufgelöst, sodass später installierte Interceptoren (MSW, Tests) greifen.                                                   |
| `headers`                  | `Record<string, string>` | –                  | Statische Header für jeden Request.                                                                                                                                                    |
| `requestTimeoutMs`         | `number`                 | `30000`            | Timeout pro Request. Danach `ApiError` mit `kind: 'timeout'`.                                                                                                                          |
| `defaultRowLimit`          | `number`                 | `10000`            | Zeilenlimit neuer Charts (ersetzt den generischen Standard 10000).                                                                                                                     |
| `refreshIntervals`         | `number[]`               | 10 s … 24 h        | Auswahl im Auto-Refresh-Menü in Sekunden. Eine konfigurierte Liste **ersetzt** die Standards; Werte ≤ 0 werden ignoriert. „Nicht aktualisieren“ und „Benutzerdefiniert“ gibt es immer. |
| `locale`                   | `'de' \| 'en'`           | –                  | Nur ohne vue-i18n in der App: Das Plugin legt dann eine eigene Instanz an.                                                                                                             |
| `registerGlobalComponents` | `boolean`                | `true`             | Registriert die sieben `Qd*`-Seitenkomponenten global.                                                                                                                                 |
| `now`                      | `() => Date`             | `() => new Date()` | Uhr für Zeitbereichs-Vorschauen („Letzte Woche = …“). Sollte zum „Jetzt“ des Backends passen.                                                                                          |
| `testMode`                 | `boolean`                | `false`            | Schaltet Chart-Animationen ab (deterministische Screenshots).                                                                                                                          |

Standard-Intervalle: `10, 30, 60, 300, 1800, 3600, 21600, 43200, 86400` Sekunden
(`DEFAULT_REFRESH_INTERVALS` in `src/keys.ts`).

## 3.2 Authentifizierung

Die Bibliothek enthält bewusst **keine** Auth-Logik und sendet `credentials: 'omit'` (keine Cookies).
Es gibt zwei Muster:

**Statischer Token** (z. B. API-Key):

```ts
createQuasarDashboard({ baseUrl, headers: { Authorization: `Bearer ${apiKey}` } })
```

**Dynamischer Token** (z. B. OAuth mit Erneuerung) über eine eigene `fetch`-Funktion:

```ts
import { useAuthStore } from 'stores/auth'

createQuasarDashboard({
  baseUrl,
  fetch: async (input, init) => {
    const token = await useAuthStore().validAccessToken() // erneuert bei Bedarf
    const headers = new Headers(init?.headers)
    headers.set('Authorization', `Bearer ${token}`)
    const res = await fetch(input, { ...init, headers })
    if (res.status === 401) useAuthStore().logout()
    return res
  },
})
```

> **Best Practice:** Leite Fehler nicht im eigenen `fetch` um. Gib die `Response` unverändert zurück;
> der Client normalisiert sie zu `ApiError` (siehe [API-Client](07-api-client.md)).

Werden Cookies benötigt (Session-Auth über gleichen Origin), kann das eigene `fetch` `credentials:
'include'` setzen: `fetch(input, { ...init, credentials: 'include' })`.

## 3.3 Uhr und Zeitzone

Zeitbereiche wie „Letzte Woche“ werden **im Backend** ausgewertet. Der Client nutzt `now()` nur für
die Vorschau im Zeitbereichs-Picker. Arbeitet das Backend mit einem festen „Jetzt“ (Testdaten), setze
dieselbe Uhr:

```ts
const fixedNow = import.meta.env.VITE_QD_NOW // z. B. '2026-06-30T00:00:00Z'
createQuasarDashboard({ baseUrl, ...(fixedNow && { now: () => new Date(fixedNow) }) })
```

Alle Zeitberechnungen der Bibliothek erfolgen in **UTC**. Zeitwerte kommen als Epoch-Millisekunden
vom Backend.

## 3.4 Injection Keys

Das Plugin stellt seine Dienste per `provide` auf App-Ebene bereit (`src/keys.ts`):

| Key                 | Typ                        | Inhalt                                                                                            |
| ------------------- | -------------------------- | ------------------------------------------------------------------------------------------------- |
| `QD_API_KEY`        | `DashboardApi`             | typisierte REST-API (`useDashboardApi()`)                                                         |
| `QD_OPTIONS_KEY`    | `ResolvedDashboardOptions` | Optionen mit Standards (`useDashboardOptions()`, intern)                                          |
| `QD_TEST_MODE`      | `boolean`                  | Animationen aus                                                                                   |
| `QD_VIZ_EXTRA`      | `Ref<ExtraFormData>`       | von `QdChartRenderer` bereitgestellt: Filter-Überschreibungen des gerade gerenderten Charts       |
| `QD_DASHBOARD_VIEW` | `DashboardViewStore`       | von `QdDashboard` bereitgestellt: Store der Dashboard-Ansicht (`components/dashboard/context.ts`) |

Die Keys sind intern. In eigenem Code nutzt du die Composables (`useDashboardApi()`) und die Stores.

## 3.5 Komponenten lokal statt global registrieren

```ts
app.use(createQuasarDashboard({ baseUrl, registerGlobalComponents: false }))
```

```vue
<script setup lang="ts">
import { QdDashboard } from '@jentsch/quasar-dashboard'
</script>
```

Lokale Imports sind für Tree-Shaking und die Typprüfung in Templates vorteilhaft. Bei globaler
Registrierung sind die Komponenten in Templates untypisiert, solange keine globale Deklaration für
`GlobalComponents` existiert.

## 3.6 Umgebungsvariablen (Muster der Demo-App)

Die Bibliothek liest keine Umgebungsvariablen. Die Demo-App zeigt ein bewährtes Muster:

| Variable            | Bedeutung                                                                             |
| ------------------- | ------------------------------------------------------------------------------------- |
| `VITE_API_BASE_URL` | → `baseUrl`                                                                           |
| `VITE_MOCK_API`     | `true`: MSW beantwortet `/api/v1` im Browser                                          |
| `VITE_QD_NOW`       | → `now` (festes „Jetzt“ für Testdaten)                                                |
| `VITE_QD_TEST_MODE` | → `testMode`                                                                          |
| `QD_API_PROXY`      | Nur Dev-Server: leitet `/api` an dieses Backend weiter, z. B. `http://localhost:8080` |

`QD_API_PROXY` liest nur `quasar.config.ts`, nicht der Browser-Code, deshalb fehlt das Präfix
`VITE_`. Mit dem Proxy bleibt `VITE_API_BASE_URL` leer: Der Browser spricht nur mit dem Dev-Server,
CORS spielt keine Rolle. Wie der Proxy arbeitet und warum er den `Origin`-Header entfernt, beschreibt
das [Backend-Handbuch, 12.5](../backend-handbuch/12-am-backend-entwickeln.md#125-frontend-und-backend-zusammen-dev-proxy).

> **Achtung bei Quasar-`.env`-Dateien:** `@quasar/app-vite` liefert Werte wie `true` je nach Quelle als
> Boolean oder String. Vergleiche deshalb robust: `String(import.meta.env.VITE_MOCK_API) === 'true'`.

## 3.7 Mehrere Instanzen

Das Plugin wird einmal pro Vue-App installiert. Mehrere Dashboards auf einer Seite sind möglich: Jede
`QdDashboard`-Instanz bekommt ihren eigenen Store, der über `dashboardId`/`slug` adressiert wird.
Zwei Instanzen **desselben** Dashboards teilen sich den Store – vermeide das oder kapsle sie in
getrennte Apps.

Weiter: [Komponenten](04-komponenten/README.md)
