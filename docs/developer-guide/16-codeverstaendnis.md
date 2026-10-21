# 16. Codeverständnis

Dieses Kapitel erklärt, **wie der Code tatsächlich arbeitet**: welche Funktion welche aufruft, wo
Zustand lebt, welche Muster sich wiederholen und welche Annahmen der Code stillschweigend trifft.
Die übrigen Kapitel beschreiben _was_ die Bibliothek kann und _wie man sie benutzt_; dieses Kapitel
beschreibt _wie sie innen funktioniert_.

| Du bist …                       | Lies                                                                                                                                                                             |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **neu im Team**                 | [Teil A](#teil-a--orientierung) und [Teil B](#teil-b--die-laufzeitumgebung) vollständig, dann den [Einarbeitungsplan](#a4-einarbeitungsplan-fünf-tage).                          |
| **erfahren, suchst ein Detail** | [Teil C](#teil-c--die-zentralen-abläufe-schritt-für-schritt) (Abläufe), [Teil E](#teil-e--invarianten) (Invarianten), [Teil H](#teil-h--wo-ändere-ich-was) (Änderungslandkarte). |
| **auf Fehlersuche**             | [Teil G](#teil-g--debugging) und [Teil F](#teil-f--bekannte-schwachstellen-und-technische-schulden).                                                                             |

Alle Pfade sind relativ zu `packages/dashboard/src/`, sofern nicht anders angegeben. Funktionsnamen
sind die tatsächlichen Bezeichner im Code; mit der Volltextsuche deiner IDE findest du sie sofort.

**Inhalt**

- [Teil A – Orientierung](#teil-a--orientierung)
- [Teil B – Die Laufzeitumgebung](#teil-b--die-laufzeitumgebung)
- [Teil C – Die zentralen Abläufe Schritt für Schritt](#teil-c--die-zentralen-abläufe-schritt-für-schritt)
- [Teil D – Code-Idiome und Muster](#teil-d--code-idiome-und-muster)
- [Teil E – Invarianten](#teil-e--invarianten)
- [Teil F – Bekannte Schwachstellen und technische Schulden](#teil-f--bekannte-schwachstellen-und-technische-schulden)
- [Teil G – Debugging](#teil-g--debugging)
- [Teil H – Wo ändere ich was?](#teil-h--wo-ändere-ich-was)
- [Teil I – Glossar: UI ↔ Code ↔ Superset](#teil-i--glossar-ui--code--superset)
- [Teil J – Selbsttest](#teil-j--selbsttest)

---

## Teil A – Orientierung

### A.1 Das Problem in einem Absatz

Die Bibliothek ist ein **Superset-ähnliches Analyse-Frontend** für Quasar. Ein Nutzer wählt ein
_Dataset_ (Tabelle), konfiguriert deklarative _Controls_ (Metriken, Dimensionen, Filter, Zeit), daraus
entstehen _Parameter_ (`ChartParams`). Ein _Viz-Plugin_ übersetzt die Parameter in eine semantische
Abfrage (`QueryContext`), das Backend rechnet sie aus und liefert Tabellen (`QueryResult[]`), und das
Plugin übersetzt diese in eine Darstellung (meist eine ECharts-Option). Gespeicherte Parameter sind ein
_Chart_; Charts in einem Raster sind ein _Dashboard_, dessen _native Filter_ als Überschreibungen
(`ExtraFormData`) in die Abfragen aller passenden Charts einfließen.

Fast der gesamte Code dient einer dieser fünf Umwandlungen:

```mermaid
flowchart LR
  A[Controls / UI] -->|setControl| B[ChartParams]
  B -->|plugin.buildQuery + ExtraFormData| C[QueryContext]
  C -->|POST /chart/data| D["QueryResult[]"]
  D -->|transformProps| E[ECharts-Option / Tabelle]
  F[NativeFilter + Werte] -->|buildChartFilterState| G[ExtraFormData]
  G --> C
```

### A.2 Die Datenstrukturen, die du kennen musst

Wer diese sieben Typen versteht, versteht 80 % des Codes. Alle stehen in `types/`.

| Typ                              | Datei                             | Was es ist                                                                                                                                           | Beispiel                                                                        |
| -------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `Dataset`                        | `types/domain.ts`                 | Tabelle mit `columns` (Typ, `groupby`, `filterable`, `is_dttm`) und gespeicherten `metrics` (`metric_name`, `expression`, `d3format`)                | `sales`                                                                         |
| `ChartParams`                    | `types/viz.ts`                    | **flaches Objekt** aller Control-Werte; Schlüssel = Control-Name. Immer mit `viz_type` und `datasource: "<id>__table"`.                              | `{ viz_type: 'bar', datasource: '1__table', x_axis: 'region', metrics: [...] }` |
| `Metric`                         | `types/query.ts`                  | `string` (Name einer gespeicherten Metrik) **oder** `AdhocMetric` (`{ expressionType: 'SIMPLE', aggregate, column, label, … }`)                      | `'total_revenue'`, `{ aggregate: 'SUM', column: { column_name: 'revenue' } }`   |
| `QueryObject`                    | `types/query.ts`                  | eine semantische Abfrage: `columns`, `metrics` (`null` = Rohdaten), `filters`, `granularity`, `time_range`, `time_grain`, `orderby`, `row_limit`, …  | siehe Reiter „Query“ im Builder                                                 |
| `QueryContext`                   | `types/query.ts`                  | Request-Body von `POST /chart/data`: `datasource`, `queries: QueryObject[]`, `result_type`, `result_format`, `force`, `form_data`                    | –                                                                               |
| `QueryResult`                    | `types/query.ts`                  | Antwort je Query: `colnames`, `coltypes`, `data` (Zeilen als Objekte), `rowcount`, `query` (Pseudo-SQL), `is_cached`, `applied_filters` …            | –                                                                               |
| `DashboardPosition`              | `types/domain.ts`                 | `position_json`: `items` (Chart- oder Markdown-Item mit `id`) **und** getrennt `layout` (`{ i, x, y, w, h }`); verbunden über `item.id === layout.i` | –                                                                               |
| `NativeFilter` / `ExtraFormData` | `types/domain.ts`, `types/viz.ts` | Filterkonfiguration des Dashboards / ihre Wirkung auf **einen** Chart (`filters`, `time_range`, `time_grain`, `granularity`)                         | –                                                                               |

> **Merke:** `ChartParams` ist bewusst untypisiert-flach (`[control: string]: unknown`), damit Controls,
> Plugins und Backend ohne Schema-Migrationen erweiterbar bleiben. Die typisierten Varianten
> (`BarParams`, `PieParams`, …) sind eine Sicht für die Plugins, keine Garantie zur Laufzeit. Deshalb
> füllt `explore.init()` fehlende Werte älterer Charts mit den Plugin-Standardwerten auf.

### A.3 Die drei Pakete und ihre Abhängigkeiten

```mermaid
flowchart TB
  demo[apps/demo<br/>Host-App] -->|"workspace:*, Vite-Alias auf src"| lib[packages/dashboard<br/>Bibliothek]
  demo -->|dynamischer Import, nur Mock-Modus| mock[packages/mock-backend<br/>MSW-Handler + In-Memory-DB]
  mock -.->|"import type (contract.ts)"| lib
  lib -->|"einzige Laufzeit-Ausnahme:<br/>@jentsch/mock-backend/shared/time-range"| mock
```

- **Die Bibliothek besitzt den API-Vertrag.** `packages/mock-backend/src/contract.ts` re-exportiert
  die Typen der Bibliothek **nur als Typen** (`export type * from …`). Zur Laufzeit hängt das
  Mock-Backend nicht von der Bibliothek ab.
- **Umgekehrte Ausnahme:** Die Zeitbereichs-Grammatik (`mock-backend/src/shared/time-range.ts`) wird
  von beiden Seiten gebraucht – vom Backend zum Filtern, von der Bibliothek für die Vorschau
  „Aufgelöstes Intervall“. Sie ist abhängigkeitsfrei und wird in die Bibliothek gebündelt
  (`utils/time-range.ts` re-exportiert sie). Jeder andere Import aus dem Mock-Backend ist per ESLint
  verboten.
- **Die Demo** bindet die Bibliothek im Entwicklungsmodus über einen Vite-Alias direkt aus `src/` ein
  (HMR), mit `QD_USE_DIST=true` aus `dist/` (beweist die Konsumierbarkeit des Pakets).
- **Außerhalb des Workspace** liegt das Spring-Boot-Backend in `backend/`. Es implementiert denselben
  Vertrag in Java und bezieht Beispieldaten und Orakel-Fälle aus dem Mock-Backend. Die Demo spricht es
  über den Dev-Proxy an (`QD_API_PROXY`). Sein Code ist im
  [Backend-Handbuch, Kapitel 7](../backend-handbuch/07-architektur-und-code.md) beschrieben.

### A.4 Einarbeitungsplan (fünf Tage)

| Tag | Ziel                      | Lies (in dieser Reihenfolge)                                                                                                                                                                      | Übung                                                                                                                                            |
| --- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Produkt und Datenmodell   | [Benutzerhandbuch](../benutzerhandbuch/README.md) Kap. 1–3; `types/domain.ts`, `types/query.ts`, `types/viz.ts`; Teil A dieses Kapitels                                                           | Demo starten, die vier Anleitungen des Benutzerhandbuchs durchklicken, im Builder den Reiter **Query** studieren.                                |
| 2   | Vom Klick zur Abfrage     | `stores/explore.ts`, `viz/shared/query.ts`, `viz/bar/*`, `viz/shared/xy.ts`, `api/http-client.ts`; [C.1](#c1-chart-builder-öffnen-ändern-ausführen)                                               | Haltepunkt in `explore.run()` setzen, einen Balken-Chart ausführen, `context` und `res` inspizieren.                                             |
| 3   | Von der Antwort zum Bild  | `components/explore/QdChartRenderer.vue`, `composables/useVizContext.ts`, `viz/shared/chart-options.ts`, `utils/format.ts`; [C.9](#c9-darstellung-vom-ergebnis-zum-bild)                          | In `transformBarProps` das Ergebnis von `pivotXY` loggen; einen Chart mit Serie und mehreren Metriken bauen und die Serien-Namen nachvollziehen. |
| 4   | Dashboards                | `stores/dashboard-view.ts`, `components/dashboard/QdDashboard.vue`, `DashboardChartItem.vue`, `utils/native-filters.ts`, `utils/grid.ts`; [C.4](#c4-dashboard-laden)–[C.7](#c7-bearbeitungsmodus) | In den Vue-Devtools den Store `qd-dashboard-view-sales-overview` beobachten, während du scrollst und einen Filter anwendest.                     |
| 5   | Backend, Tests, Werkzeuge | `mock-backend/src/handlers/chartData.ts`, `engine/aggregate.ts` (`executeQuery`); [Testing](13-testing.md); Teil D–G dieses Kapitels                                                              | Einen Unit-Test für `buildChartFilterState` mit einem neuen Fall schreiben; `pnpm test` und `pnpm test:e2e` lokal ausführen.                     |

Am Ende solltest du die Fragen im [Selbsttest](#teil-j--selbsttest) beantworten können.

---

## Teil B – Die Laufzeitumgebung

### B.1 Start: was `createQuasarDashboard()` einrichtet

`plugin.ts` → `createQuasarDashboard(options).install(app)`:

1. `resolveOptions()` (`options.ts`) setzt Standardwerte (Timeout 30 s, Zeilenlimit 10.000,
   Refresh-Intervalle, `now`).
2. `createApiClient()` + `createDashboardApi()` → `app.provide(QD_API_KEY, api)`.
3. `app.provide(QD_OPTIONS_KEY, resolved)` und `app.provide(QD_TEST_MODE, …)`.
4. `installMessages()`: sucht die vue-i18n-Instanz **des Hosts** (`findHostI18n` über
   `app.__VUE_I18N_SYMBOL__`, Fallback `I18nInjectionKey`) und mischt `qdMessages` per
   `mergeLocaleMessage` ein. Gibt es keine, wird nur mit der Option `locale` eine eigene angelegt;
   sonst wirft die Installation einen Fehler.
5. `registerECharts()` (`viz/echarts.ts`) registriert die tree-geshakten ECharts-Module – einmalig.
6. `registerBuiltinVizTypes()` (`viz/builtins.ts`) trägt die acht Plugins in die Registry ein.
7. Optional die globalen Komponenten `Qd*`.

**Reihenfolge im Host ist wichtig:** Pinia und vue-i18n müssen **vor** dem Plugin installiert sein.
Die Demo regelt das über die Boot-Reihenfolge `boot: ['i18n', 'msw', 'dashboard']`
(`apps/demo/quasar.config.ts`); `msw` steht vor `dashboard`, damit der Service Worker läuft, bevor die
erste Komponente Daten anfragt.

### B.2 Wie Stores an die API kommen

Stores sind **Pinia-Setup-Stores** und rufen `useDashboardApi()` (= `inject(QD_API_KEY)`) direkt in
ihrer Setup-Funktion auf. Das funktioniert, weil Pinia die Setup-Funktion im Kontext der App ausführt
(`app.runWithContext`), sobald `app.use(pinia)` gelaufen ist – `inject` findet dann die App-weiten
`provide`-Werte des Plugins.

Folgen für dich:

- Ein Store darf erst benutzt werden, wenn das Plugin installiert ist; sonst wirft
  `useDashboardApi()` „API not available“.
- In Unit-Tests baut `createTestContext()` (`test/unit/helpers.ts`) genau diesen Zustand nach: App +
  Pinia + `provide(QD_API_KEY)` + `setActivePinia`. Danach kannst du jeden Store in Node aufrufen.
- `useDashboardOptions()` hat dagegen einen Fallback auf Standardwerte und wirft nie.

### B.3 Lebenszyklus eines HTTP-Requests

Jeder Request geht durch genau eine Funktion: `send()` in `api/http-client.ts`.

```mermaid
sequenceDiagram
  participant C as Store / Composable
  participant E as api/endpoints/*.ts
  participant H as http-client send()
  participant F as fetch
  C->>E: z. B. chartData.query(context, signal)
  E->>H: post('/chart/data', {...context, result_format: 'json'}, signal)
  H->>H: URL = baseUrl + apiPrefix + path + encodeQuery()
  H->>H: signal = AbortSignal.any([signal, AbortSignal.timeout(ms)])
  H->>F: fetch(url, { credentials: 'omit', headers, body: JSON })
  alt Netzwerkfehler / Abbruch / Timeout
    F-->>H: throw
    H-->>C: toApiError(e, signal) → kind network | abort | timeout
  else HTTP 4xx/5xx
    F-->>H: Response !ok
    H-->>C: errorFromResponse(res) → ApiError(status, body), kind http
  else OK
    F-->>H: Response
    H-->>C: JSON (204/leer → undefined, ungültiges JSON → ApiError)
  end
```

Wissenswert:

- **Listenabfragen** (`filters`, `order_column`, `page`, …) werden als URL-kodiertes JSON in **einem**
  Parameter `q` gesendet (`encodeQuery` erkennt sie mit `isListQuery`); andere Parameter einzeln.
  Superset verwendet hier Rison – diese API nicht.
- **Abbruch vs. Timeout:** `toApiError(e, userSignal)` prüft zuerst, ob _dein_ Signal abgebrochen
  wurde (`kind: 'abort'`), sonst ob der Timeout zuschlug (`DOMException` `TimeoutError` →
  `kind: 'timeout'`). Aufrufer ignorieren `abort` immer (siehe [D.1](#d1-rennen-zwischen-requests-verhindern)).
- `fetch` wird bei **jedem** Request neu aufgelöst (`options.fetch ?? globalThis.fetch`). Dadurch
  greifen Mocks (MSW, Tests), die erst nach der Plugin-Installation eingerichtet werden.
- Es gibt keine Authentifizierung im Client: `credentials: 'omit'`, nur statische `headers`. Auth
  gehört in einen eigenen `fetch` des Hosts ([Konfiguration](03-konfiguration.md)).

### B.4 Wo Zustand lebt

| Zustand                                           | Ort                                                                                               | Lebensdauer                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Listen und Cache von Datasets, Charts, Dashboards | `stores/datasets.ts`, `charts.ts`, `dashboards.ts` (`byId`-Maps)                                  | App-weit, bis zum Neuladen                                      |
| Alles im Chart-Builder                            | `stores/explore.ts` (**ein** Store `qd-explore`)                                                  | App-weit; `init()` setzt ihn bei jedem Öffnen neu               |
| Alles einer Dashboard-Ansicht                     | `stores/dashboard-view.ts`, **ein Store je Dashboard-Schlüssel** (`qd-dashboard-view-<id\|slug>`) | App-weit, **überlebt Routenwechsel**; `load()` setzt ihn zurück |
| Daten eines frei stehenden `QdChartRenderer`      | `useChartData()` in der Komponente                                                                | solange die Komponente lebt                                     |
| Größe eines Charts                                | `QdChartRenderer` (`ResizeObserver`)                                                              | Komponente                                                      |
| Filterwerte eines Dashboards in der URL           | Query-Parameter `native_filters`                                                                  | Browser-Verlauf / Link                                          |
| Kartenansicht der Dashboard-Liste                 | `localStorage` (`qd-dashboard-list-view`)                                                         | Browser                                                         |

---

## Teil C – Die zentralen Abläufe Schritt für Schritt

### C.1 Chart-Builder: öffnen, ändern, ausführen

```mermaid
sequenceDiagram
  participant B as QdChartBuilder.vue
  participant S as explore store
  participant CP as ControlPanel / ControlRenderer
  participant P as Viz-Plugin
  participant API as api.chartData
  participant R as QdChartRenderer (gesteuert)
  B->>S: watch(props) → initialize() → init({ chartId | datasetId, vizType })
  S->>S: params = { ...initialParams(plugin, ds), ...clone(chart.params) }
  S->>S: savedParams = clone(params)
  B->>S: bei chartId: run()
  CP->>B: emit('update', name, value)
  B->>S: setControl(name, value) → params = { ...params, [name]: value }
  S->>S: computed: errors, canRun, stale, dirty, queryContext
  B->>S: „Chart aktualisieren“ / Strg+Enter → run()
  S->>S: controller?.abort(), dann snapshot = clone(params)
  S->>P: buildQueryContext(plugin, snapshot) → plugin.buildQuery(params, { filters: [] })
  S->>API: query(context, signal)
  API-->>S: res.result
  S->>S: if (controller !== c) return  ← Rennen-Schutz
  S->>S: results, status = 'success', lastRunParams = snapshot
  R->>P: plugin.component (params, results, width, height, dataset)
  P->>P: transformProps(params, results, ctx) → ECharts-Option
```

**Die abgeleiteten Werte** im Explore-Store sind der Kern der Builder-Logik:

| `computed`     | Berechnung                                                                                    | Wirkung in der UI                                  |
| -------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `plugin`       | `getVizPlugin(params.viz_type)`                                                               | welches Control-Panel, welche Galerie-Kachel aktiv |
| `errors`       | `plugin.validate(params, dataset)`                                                            | rote Meldungen am Control (`errorsByControl`)      |
| `canRun`       | Plugin + Dataset vorhanden und keine `errors`                                                 | Knopf „Chart aktualisieren“ aktiv                  |
| `stale`        | `dataPart(lastRunParams) !== dataPart(params)`                                                | Vorschau blass, Knopf gelb                         |
| `dirty`        | `stable(savedParams) !== stable(params)` oder Name geändert; bei neuem Chart: Dataset gewählt | Leave-Guard, Hinweis beim Verlassen                |
| `queryContext` | `buildQueryContext(plugin, params)`                                                           | CSV-Export im Builder                              |

`dataPart()` serialisiert die Parameter **ohne** die Controls des Reiters „Anpassen“
(`customizeControls`) und mit sortierten Schlüsseln. Deshalb macht eine Farbänderung die Vorschau
nicht „veraltet“. Daraus folgt eine harte Regel für Plugins: `buildQuery` **darf keine** Anpassen-Controls
lesen ([Invariante E.4](#teil-e--invarianten)).

**Zwei Betriebsarten des Renderers.** Der Builder gibt `results` vor (gesteuerter Modus:
`props.results !== null`), der Renderer fragt dann nicht selbst. Ohne `results` (z. B.
`<qd-chart-renderer :chart-id="1">`) lädt er über `useChartData()` selbst. Das entscheidet
`controlled` in `QdChartRenderer.vue`.

**Strg+Enter** wird in `QdChartBuilder.vue` mit `addEventListener('keydown', …, true)` in der
**Capture-Phase** abgefangen – sonst würde z. B. ein offenes `QSelect` das Enter verbrauchen.

### C.2 Typ- und Datasetwechsel

**Typwechsel** (`explore.changeVizType` → `viz/shared/params.ts` `transferParams`):

1. `initialParams(toPlugin, dataset)` liefert die Standardwerte des Zieltyps.
2. Für alle Schlüssel in `TRANSFERABLE_CONTROLS` (Filter, Zeit, Darstellung …) wird der alte Wert
   übernommen – aber **nur**, wenn der Quelltyp das Control überhaupt anbietet (`offered`). Grund:
   Eine Tabelle hat intern `show_legend: false`, das darf die Legende eines Balkendiagramms nicht
   abschalten (das war ein echter Fehler, siehe Git-Historie „keep the legend after a viz switch“).
3. `collectSelections()` sammelt alle Metriken und Spalten des Quelltyps **in Panel-Reihenfolge**.
4. Diese werden der Reihe nach auf die Metrik- und Spalten-Controls des Zieltyps verteilt:
   `metrics` nimmt alle restlichen, `metric` die nächste; Spalten nur, wenn sie zur `columnKind` des
   Ziel-Controls passen (`columnMatchesKind`).

**Datasetwechsel** (`explore.changeDataset` → `adaptParamsToDataset`): Referenzen auf Spalten oder
Metriken, die im neuen Dataset fehlen, werden entfernt bzw. zurückgesetzt; die Namen der betroffenen
Controls gehen an die UI (`resetControls`) und erscheinen als Warnung.

### C.3 Speichern eines Charts

1. `SaveChartDialog.vue` liefert `{ sliceName, description, asNew, dashboardId | newDashboardTitle }`.
2. `QdChartBuilder.save()`: Bei „Neues Dashboard“ wird **zuerst** das Dashboard angelegt
   (`dashboards.create`), dann dessen Id verwendet.
3. `explore.save()` baut den Payload: `params` (geklont), `query_context` (für Backend-Caching und
   Reports, wie in Superset) und optional `dashboards: [id]`.
4. `PUT /chart/{id}` (überschreiben) oder `POST /chart/` (neu / „Speichern als“).
5. Das **Backend** hängt den Chart an die genannten Dashboards an (`appendChartItem` in
   `mock-backend/src/handlers/relations.ts`: unten, Standardgröße). Die Liste `Chart.dashboards` ist
   kein gespeichertes Feld, sondern wird vom Backend aus den `position_json` aller Dashboards
   abgeleitet (`chartDashboardIds`).
6. Danach gilt der Stand als gespeichert (`savedParams`, `savedSliceName`), `dirty` wird `false`.
7. Die **Demo** ändert bei einem neuen Chart die Route auf `?chart=<id>`; `QdChartBuilder` beobachtet
   `chartId` und initialisiert sich neu (inklusive einer neuen Abfrage).

### C.4 Dashboard laden

`QdDashboard.vue` erzeugt beim Setup **einmalig** den Store-Schlüssel aus `dashboardId ?? slug` und
holt `useDashboardViewStore(key)`. Der Store wird per `provide(QD_DASHBOARD_VIEW)` an alle Kinder
weitergegeben (`useDashboardView()` in `components/dashboard/context.ts`).

`watch([dashboardId, slug], load, { immediate: true })` → `store.load(idOrSlug, { initialFilters })`:

1. `abortAll()` – laufende Abfragen und Warteschlange eines früheren Besuchs abbrechen.
2. `discardEdit()`, `dashboard = null`, alle `chartStates` löschen. **Warum?** Der Store überlebt
   Routenwechsel. Ohne Reset würde das alte Dashboard sofort gerendert, seine Items meldeten sich als
   sichtbar, und das spätere Zurücksetzen ließe sie für immer in „Wird geladen“ hängen
   ([ADR-023](../DECISIONS.md)).
3. `GET /dashboard/{id}` und `GET /dashboard/{id}/charts` **parallel** (`Promise.all`).
4. `normalizePosition()` repariert `position_json` (verwaiste Layout-Einträge, doppelte Ids, Items
   ohne Layout, Größen außerhalb des Rasters) und warnt in der Konsole.
5. Alle benötigten Datasets laden (je Dataset einmal; `datasetStore.fetchOne` bündelt parallele
   Aufrufe über `inflight`).
6. Filterwerte: Standardwerte der Filter, überschrieben von `initialFilters` aus der URL.
7. Items, deren Chart fehlt, bekommen sofort `status: 'missing'`.
8. `applyDefaultFirstItems()`: Filter mit „Ersten Wert als Default“ holen ihren ersten Wert.
9. **Zuletzt** `dashboard.value = …`. Erst jetzt rendert das Template die Items – so starten keine
   Chart-Abfragen, bevor Datasets und Filter bereit sind.

### C.5 Laden nach Bedarf und Warteschlange

```mermaid
stateDiagram-v2
  [*] --> idle: itemState() legt an
  idle --> queued: requestChart() (sichtbar) / refreshChart()
  queued --> loading: pump() startet execute() (max. 6 parallel)
  loading --> success
  loading --> error
  queued --> blocked: Pflichtfilter ohne Wert
  queued --> missing: Chart nicht vorhanden
  blocked --> queued: applyFilters() mit Wert
  success --> queued: Filter geändert / Refresh
  error --> queued: Erneut versuchen
  success --> idle: Filter geändert, Item unsichtbar
```

Die Kette im Detail:

1. `DashboardChartItem.vue` beobachtet sich mit einem `IntersectionObserver` (`rootMargin: 200px`).
   Beim ersten Treffer: `store.requestChart(item.id)`, danach trennt sich der Observer.
2. `requestChart()` setzt `visible = true` und reiht **nur** im Zustand `idle` ein.
3. `refreshChart()` entfernt einen bereits wartenden Auftrag desselben Items (Dedup), setzt
   `queued` und schiebt einen Auftrag in `queue`.
4. `pump()` startet Aufträge, solange `running < MAX_PARALLEL_REQUESTS` (6). Jeder fertige Auftrag
   ruft `pump()` erneut auf.
5. `execute()` prüft `missing` und `blocked` (Pflichtfilter), baut `queryContextFor(itemId)`
   (inklusive nativer Filter und Dashboard-Farbschema), bricht eine laufende Abfrage desselben Items
   ab und führt die neue aus. Der Rennen-Schutz vergleicht `controllers.get(itemId) !== controller`.

`refreshChart()` gibt ein Promise zurück, das erst nach Abschluss der Abfrage erfüllt wird. Darauf
baut `refreshAll()` auf (und damit das Auto-Refresh, das erst nach Ende aller Abfragen neu plant).

### C.6 Native Filter anwenden

```mermaid
flowchart LR
  FB[FilterBar / NativeFilterControl] -->|setFilterDraft| D[(filterDraft)]
  D -->|Filter anwenden: applyFilters| A[(filterApplied)]
  A --> BCS[buildChartFilterState<br/>je Chart]
  BCS --> X[ExtraFormData]
  X --> BQ[baseQuery: extra hat Vorrang<br/>vor den Chart-Parametern]
  A -->|watch, router.replace| URL[?native_filters=…]
```

- **Entwurf und angewendet sind getrennt** (`filterDraft` / `filterApplied`); `filtersPending`
  vergleicht beide per JSON.
- `applyFilters()` merkt sich **vorher** je Chart die serialisierte `ExtraFormData`, übernimmt den
  Entwurf und vergleicht **nachher**. Nur Charts mit geänderter Wirkung (oder nun entsperrte
  Pflichtfilter-Charts) laden neu – sichtbare sofort, unsichtbare werden auf `idle` gesetzt und laden
  beim nächsten Sichtbarwerden.
- `buildChartFilterState()` (`utils/native-filters.ts`) ist eine reine Funktion. Je Filter prüft sie
  Geltungsbereich, Dataset-Abgleich (gleiches Dataset **oder** gleichnamige Spalte; Zeitfilter:
  irgendeine Zeitspalte) und Wert. Ergebnis: `extra` für die Query, `applied` und `rejected` für den
  Filter-Indikator, `missingRequired` für gesperrte Charts.
- `toQueryFilters()` übersetzt Werte in Query-Filter: Einfachauswahl → `==`/`!=`, Mehrfachauswahl →
  `IN`/`NOT IN`, Bereich → `>=`/`<=`. Alle tragen `isExtra: true`. Das hat eine Wirkung im
  Backend: Fehlt die Spalte im Dataset, scheitert die Abfrage **nicht** (wie bei einem Chart-Filter),
  sondern der Filter wird übersprungen und in `rejected_filters` gemeldet (`not_in_datasource`).
- `baseQuery()` (`viz/shared/query.ts`) kombiniert Chart-Filter **UND** Dashboard-Filter. Zeitspalte,
  Zeitbereich und Körnung des Dashboards **ersetzen** die des Charts.
- **Kaskaden:** `NativeFilterControl` lädt seine Werteliste mit `cascadeFilters(filter, all, values)` –
  die aktuellen Werte der Elternfilter werden zu Filtern der Werte-Abfrage.

### C.7 Bearbeitungsmodus

- `enterEdit()` klont `position`, `json_metadata` und Eigenschaften in **Entwürfe**
  (`draftPosition`, `draftMetadata`, `draftProperties`) und leert die Historie.
- Die `computed` `position`, `metadata` und `properties` liefern im Bearbeitungsmodus den Entwurf,
  sonst den gespeicherten Stand. Alle Komponenten lesen nur diese `computed` – sie wissen nicht, ob
  gerade bearbeitet wird.
- **Jede** Layout-Änderung läuft durch `mutate(fn)`: Kopie anlegen, `fn` darauf anwenden, nur bei
  echter Änderung (JSON-Vergleich) den alten Stand in die `History` schieben und den Entwurf ersetzen.
  So entsteht genau ein Undo-Schritt pro Benutzeraktion.
- `DashboardGrid.vue` hält eine **lokale** Kopie des Layouts für `grid-layout-plus` und meldet erst am
  **Ende** einer Interaktion (`onLayoutUpdated`) ein neues Layout – und nur, wenn sich die Geometrie
  laut `layoutKey()` geändert hat. Ohne diese Filterung würde jedes Pixel einer Ziehbewegung einen
  Undo-Schritt erzeugen.
- Tastatur: `DashboardGrid.onKeydown` → `nudgeItem()` (begrenzt auf das Raster) → `update:layout`.
- `save()` sendet `PUT /dashboard/{id}` mit Eigenschaften, `position_json` und `json_metadata`, ersetzt
  `dashboard` durch die Serverantwort und ruft `discardEdit()` (verlässt den Bearbeitungsmodus).
- **Ausnahme Filter:** `saveFilters()` speichert sofort per `PUT /dashboard/{id}/filters`, aktualisiert
  `dashboard.json_metadata` **und** den Entwurf, übernimmt bestehende Filterwerte und lädt alle
  sichtbaren Charts neu.
- `dirty` vergleicht alle drei Entwürfe per JSON mit dem gespeicherten Stand.

### C.8 Auto-Refresh

`QdDashboard.vue` ruft `useAutoRefresh(() => editMode ? 0 : refreshInterval, () => refreshAll({ force: true, respectImmune: true }))`.

- `useAutoRefresh` (`composables/useAutoRefresh.ts`) plant mit einer **`setTimeout`-Kette**, nicht mit
  `setInterval`: Der nächste Lauf wird erst nach dem Ende des vorigen Callbacks geplant (`tick` →
  `finally` → `schedule`). Langsame Abfragen stauen sich so nicht.
- Ist der Tab verborgen, setzt `tick` nur `overdue = true`; `visibilitychange` holt den Lauf nach.
- Der Intervall-Getter ist reaktiv (`watch(() => toValue(intervalSec), schedule)`): Wechsel in den
  Bearbeitungsmodus liefert `0` und stoppt den Timer automatisch.
- `refreshAll()` lädt nur **sichtbare** Items (außer `includeHidden`) und überspringt
  `timed_refresh_immune_slices`. Danach setzt es `lastRefreshed` (Anzeige „Zuletzt aktualisiert“).

### C.9 Darstellung: vom Ergebnis zum Bild

1. `QdChartRenderer.vue` misst seine Größe per `ResizeObserver`, ermittelt das Plugin und entscheidet
   zwischen Fehlerkarte, Leerzustand (`rowcount` der ersten Query ist 0), Ladeanzeige und Plugin.
2. Die Plugin-Komponente ist per `defineAsyncComponent` ein eigener Chunk und bekommt
   `params`, `results`, `width`, `height`, `dataset`.
3. `useVizContext(() => props.dataset)` liefert einen reaktiven `TransformContext`: Sprache,
   Dunkelmodus, Animation (aus `QD_TEST_MODE`), übersetzte Standardlabels und – wichtig –
   `metrics`: Anzeigename und `d3format` jeder gespeicherten Metrik (`metricMetaOf`).
4. `transformProps(params, results, ctx)` ist eine **reine Funktion**. Für Balken und Linien formt
   `pivotXY()` (`viz/shared/xy.ts`) die Zeilen in Kategorien × Serien um: Serienwerte natürlich
   sortiert, `∅` (`NULL_LABEL`) zuletzt, Metriken in konfigurierter Reihenfolge, fehlende
   Kombinationen als `null`.
5. **Zahlenformat** (`chart-options.ts`): `metricFormat(label, chartFormat, ctx)` – ein explizit
   gewähltes Format gewinnt; beim Standard `SMART_NUMBER` gilt das `d3format` der gespeicherten
   Metrik. Achsen nutzen `formatAxisNumber` (kompakt), Tabellen und Tooltips `formatCellNumber`
   (vollständig) – siehe `utils/format.ts`.
6. `QdEChart.vue` übergibt die Option an `vue-echarts` mit `update-options="{ notMerge: true }"`. Ohne
   `notMerge` würde ECharts Optionen eines vorherigen Typs (z. B. eine Legende) beibehalten.

**Sonderfall: Visualisierungen, die selbst abfragen.** Die Tabelle mit serverseitiger Paginierung
lädt jede Seite selbst (`TableChart.vue` → `api.chartData.query` mit `row_offset`). Damit dabei die
Dashboard-Filter gelten, stellt `QdChartRenderer` die aktuelle `ExtraFormData` per
`provide(QD_VIZ_EXTRA)` bereit; die Tabelle holt sie mit `inject`.

### C.10 Der Weg durch das Mock-Backend

1. **MSW** fängt `fetch` ab – im Browser per Service Worker (`browser.ts`), in Node-Tests per
   `setupServer` (`node.ts`), in Playwright per `@msw/playwright` (Fixture
   `apps/demo/e2e/fixtures.ts`; `playwright.ts` liefert dafür `createDb`/`createHandlers`).
2. `createHandlers()` (`handlers/index.ts`) registriert die Routen; **Reihenfolge zählt**:
   `/chart/data` vor `/chart/:id`.
3. `guarded()` (`handlers/util.ts`) simuliert Latenz und wandelt Fehler in Superset-artige
   Fehlerantworten (400/404/409/422) um.
4. `runQueryContext()` (`handlers/chartData.ts`) validiert den `QueryContext` und ruft je Query
   `executeQuery()` auf; ein einfacher Cache markiert wiederholte Abfragen ohne `force` als
   `is_cached`.
5. `executeQuery()` (`engine/aggregate.ts`) arbeitet in fester Reihenfolge: Parameter prüfen →
   Zeitfilter → übrige Filter → Zeit-Bucketing nach Time Grain → Gruppieren/Aggregieren →
   Serienlimit → Sortierung → Offset/Limit → Metadaten und Pseudo-SQL (`engine/sql.ts`).
6. Daten: Metadaten (Datasets, Charts, Dashboards) in einer In-Memory-DB (`db/store.ts`), in der Demo
   in `localStorage` gespiegelt; Faktenzeilen deterministisch aus `db/seed.ts` (PRNG mit Seed 42).
   „Jetzt“ ist fest der 30.06.2026 (`SEED_NOW`).

---

## Teil D – Code-Idiome und Muster

Diese Muster wiederholen sich überall. Wer sie erkennt, liest den Code deutlich schneller – und wer
neuen Code schreibt, sollte sie einhalten.

### D.1 Rennen zwischen Requests verhindern

```ts
controller?.abort()
const c = new AbortController()
controller = c
try {
  const res = await api.chartData.query(context, c.signal)
  if (controller !== c) return // inzwischen wurde eine neuere Anfrage gestartet
  results.value = res.result
} catch (e) {
  const err = toApiError(e, c.signal)
  if (err.isAbort || controller !== c) return // Abbruch ist kein Fehler
  error.value = err
} finally {
  if (controller === c) controller = null
}
```

Zu finden in `explore.run`, `useChartData.refresh`, `dashboard-view.execute` (dort je Item über eine
`Map`) und den `fetchList`-Funktionen der Stores. **Warum der zusätzliche Vergleich, wenn doch
abgebrochen wird?** Weil eine Antwort schon unterwegs sein kann, wenn `abort()` aufgerufen wird.

### D.2 Snapshot vor `await`

`explore.run()` klont `params` **vor** dem Request (`snapshot = clone(params.value)`) und setzt danach
`lastRunParams = snapshot`. Ändert der Nutzer während der Abfrage ein Control, vergleicht `stale`
korrekt mit dem Stand, der tatsächlich abgefragt wurde.

### D.3 Unveränderliche Updates

```ts
params.value = { ...params.value, [name]: value } // nicht: params.value[name] = value
filterDraft.value = { ...filterDraft.value, [filterId]: value }
```

Neue Objekte machen Änderungen für `watch` ohne `deep`, für JSON-Vergleiche und für Snapshots
eindeutig. Ausnahme ist `mutate()` im Dashboard-Store: Es arbeitet zwar mutierend, aber auf einer
**Kopie**, die danach als Ganzes zugewiesen wird.

### D.4 `clone()` statt `structuredClone`

`utils/clone.ts` macht `JSON.parse(JSON.stringify(toRaw(value)))`. `structuredClone` scheitert an
reaktiven Proxies (`DataCloneError`). Die Einschränkung (nur JSON-Daten) ist gewollt: Alles, was
geklont wird – Parameter, Layouts, Filterwerte – muss ohnehin JSON-serialisierbar sein, weil es
gespeichert oder in die URL geschrieben wird.

### D.5 `shallowRef` für große, unveränderliche Daten

`results`, `chart`, `dashboard`, `error` sind `shallowRef`. Ergebnisse können 50.000 Zeilen haben;
eine tiefe Reaktivität würde jede Zeile in einen Proxy hüllen. Diese Werte werden immer als Ganzes
ersetzt, nie innen verändert.

### D.6 JSON-Vergleich für „geändert?“

`stale`, `dirty`, `filtersPending`, `applyFilters` und `useChartData` vergleichen serialisierte Werte
(`stable()`, `json()`, `layoutKey()`). Das ist einfach und robust, solange die Schlüsselreihenfolge
stabil bleibt; wo sie es nicht ist, wird sortiert (`dataPart`, `layoutKey`).
`useChartData` beobachtet `JSON.stringify(queryContext.queries)` – reine Darstellungsänderungen ändern
die Queries nicht und lösen deshalb keine Abfrage aus.

### D.7 Strenge TypeScript-Optionen und ihre Spuren im Code

`tsconfig.base.json` aktiviert `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` und
`verbatimModuleSyntax`. Das erklärt einige ungewohnte Schreibweisen:

| Schreibweise                             | Grund                                                                                   |
| ---------------------------------------- | --------------------------------------------------------------------------------------- |
| `...(signal && { signal })`              | `exactOptionalPropertyTypes`: ein optionales Feld darf nicht explizit `undefined` sein. |
| `res.result[0] ?? null`, `queries[0]?.…` | `noUncheckedIndexedAccess`: Array-Zugriffe sind `T \| undefined`.                       |
| `clean(obj)` in `viz/shared/query.ts`    | entfernt `undefined`-Werte aus Query-Objekten (vergleichbar, saubere Snapshots).        |
| `import type { … }`                      | `verbatimModuleSyntax`: reine Typ-Importe müssen markiert sein.                         |

### D.8 Store-Fabrik

`useDashboardViewStore(key)` erzeugt pro Schlüssel **eine** Store-Definition und merkt sie sich in
einer `Map` (`definitions`). So existieren mehrere Dashboard-Ansichten nebeneinander, und derselbe
Schlüssel liefert immer denselben Store. Der Typ `DashboardViewStore` ist `ReturnType` der Fabrik.

### D.9 Kontext per `provide`/`inject`

Komponenten unterhalb von `QdDashboard` erhalten den Store über `useDashboardView()`, nicht über
Props. `useDashboardView()` wirft, wenn es außerhalb eines Dashboards benutzt wird – bewusst, damit
Fehlverwendung sofort auffällt. Ebenso: `QD_API_KEY`, `QD_OPTIONS_KEY`, `QD_TEST_MODE`, `QD_VIZ_EXTRA`
(`keys.ts`).

### D.10 Router optional

Die Bibliothek importiert **nie** `vue-router`. Wo sie einen Router braucht (URL-Filter, Leave-Guard),
holt sie `$router` aus `getCurrentInstance()?.appContext.config.globalProperties` und beschreibt die
benötigte Oberfläche als lokales Interface (`RouterLike`). Ohne Router funktioniert alles außer diesen
beiden Komfortfunktionen.

### D.11 Reine Funktionen für die Logik, Komponenten für die Verdrahtung

`buildQuery`, `validate`, `transformProps`, `utils/*`, `viz/shared/*` haben keine Seiteneffekte und
importieren kein Vue (außer Typen). Sie laufen in Node-Unit-Tests ohne DOM. Komponenten verbinden nur
Store, Composables und diese Funktionen. **Faustregel für neuen Code:** Steckt Logik in einer
Komponente, gehört sie wahrscheinlich in eine reine Funktion mit Test.

### D.12 Registry mit `markRaw`

`registerVizType()` speichert Plugins mit `markRaw` (auch die Komponente). Plugins sind Konfiguration,
keine Zustände; ohne `markRaw` würde Vue sie beim Ablegen in reaktiven Strukturen in Proxies hüllen
(Warnungen bei Komponenten, unnötige Kosten).

### D.13 i18n-Schlüssel ohne Präfix in der Konfiguration

Plugins, Controls und Validierungsfehler nennen Schlüssel **ohne** `qd.` (`labelKey:
'explore.controls.donut'`); die Komponenten setzen `qd.` davor. Neue Texte immer in `i18n/en.ts`
(definiert das Schema) **und** `i18n/de.ts` (muss es erfüllen, sonst Compile-Fehler).

### D.14 Fehler zeigen

- Ladefehler einer Ansicht → `QdErrorCard` mit „Erneut versuchen“ (Zustand im Store, z. B.
  `loadError`).
- Fehler einer Aktion (Speichern, Löschen) → `$q.notify({ type: 'negative', message: errorMessage(e, t) })`;
  `components/common/error-message.ts` übersetzt `ApiError`-Arten in Texte.
- Abbrüche werden nie angezeigt.

### D.15 Fremdbibliotheken hinter Adaptern

`grid-layout-plus` nur in `DashboardGrid.vue`, ECharts-Module nur in `viz/echarts.ts`, `v-html` nur im
Markdown-Renderer (nach `DOMPurify`). ESLint erzwingt die ersten beiden (`no-restricted-imports`), die
dritte über `vue/no-v-html`. Wer eine Bibliothek austauschen will, ändert genau eine Datei.

### D.16 Testbarkeit eingebaut

Jedes bedienbare Element hat ein `data-testid` (`qd-<bereich>-<element>`); Uhrzeit (`now`) und
Animationen (`testMode`) sind injizierbar; die Auto-Refresh-Uhr nimmt ein austauschbares `document`
(`VisibilitySource`). Neue UI braucht dasselbe.

---

## Teil E – Invarianten

Regeln, auf die sich der Code verlässt, ohne sie überall zu prüfen. Verletzt neuer Code eine davon,
entstehen schwer auffindbare Fehler.

| #    | Invariante                                                                                                | Wo sichergestellt                                                   | Was bei Verletzung passiert                                                    |
| ---- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| E.1  | Metrik-Labels sind je Query eindeutig (sie werden zu Spaltennamen).                                       | `validateMetrics` (Plugins), Backend `DUPLICATE_METRIC_LABEL_ERROR` | Ergebnisspalten überschreiben sich; Backend antwortet 422.                     |
| E.2  | `item.id` ist eindeutig, jedes `layout.i` gehört zu genau einem Item.                                     | `normalizePosition`, `uniqueItemId`                                 | Doppelte Kacheln, verwaiste Layouts, kaputtes Undo.                            |
| E.3  | `params.datasource` hat die Form `"<id>__table"`.                                                         | `datasourceString`, `initialParams`                                 | `datasourceId()` liefert `null`, Speichern scheitert („No dataset selected“).  |
| E.4  | `buildQuery` liest **keine** Controls des Reiters „Anpassen“.                                             | Konvention, Review                                                  | „Veraltet“-Erkennung falsch; Dashboards fragen bei Farbwechsel nicht neu ab.   |
| E.5  | Viz-Komponenten deklarieren alle `VizComponentProps` (`params`, `results`, `width`, `height`, `dataset`). | Konvention, TSDoc an `VizPlugin.component`                          | Props landen als DOM-Attribute, Vue-Warnung.                                   |
| E.6  | Jedes verwendete ECharts-Modul ist in `viz/echarts.ts` registriert.                                       | ESLint verbietet `import 'echarts'`                                 | Chart bleibt leer, ECharts meldet in der Konsole ein nicht importiertes Modul. |
| E.7  | Alle Werte in Parametern, Layouts und Filterwerten sind JSON-serialisierbar.                              | `clone()`, Persistenz                                               | Werte gehen beim Klonen/Speichern/in der URL verloren (z. B. `Date`, `Map`).   |
| E.8  | Zeitberechnungen sind UTC, Intervalle halboffen `[since, until)`, „jetzt“ kommt aus `options.now`.        | `shared/time-range.ts`, `useDashboardOptions().now`                 | Vorschau und Backend weichen ab; Off-by-one an Tagesgrenzen.                   |
| E.9  | Es gibt höchstens **einen** Chart-Builder gleichzeitig (Store `qd-explore` ist ein Singleton).            | Konvention                                                          | Zwei Builder teilen sich Parameter und Ergebnisse.                             |
| E.10 | Dashboard-Items werden nur innerhalb von `QdDashboard` gerendert.                                         | `useDashboardView()` wirft                                          | Laufzeitfehler mit klarer Meldung.                                             |
| E.11 | `chartStates` eines Items existieren, bevor es rendert (`itemState()` legt sie bei Bedarf an).            | `itemState()` mit `??=`                                             | –                                                                              |
| E.12 | Texte existieren in `en.ts` und `de.ts`; Komponenten enthalten keinen Freitext.                           | TypeScript-Schema, ESLint `no-raw-text`                             | Schlüssel statt Text in der UI; Lint-Fehler.                                   |

---

## Teil F – Bekannte Schwachstellen und technische Schulden

Ehrliche Liste des aktuellen Stands, mit Fundort und Lösungsidee. Vor einer Änderung in diesen Bereichen
lohnt ein Blick hierher.

| Thema                                           | Fundort                                                                            | Beschreibung                                                                                                                                                                                   | Lösungsidee                                                                                    |
| ----------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Leave-Guard reagiert auf Query-Änderungen       | `composables/useDirtyGuard.ts` (`router.beforeEach`, Vergleich `fullPath`)         | Bei ungespeicherten Änderungen löst das Schreiben von `?native_filters=` (`router.replace`) die Frage „Ungespeicherte Änderungen“ aus – z. B. beim Speichern von Filtern im Bearbeitungsmodus. | Nur `path` vergleichen oder reine Query-Änderungen durchlassen.                                |
| Zeitbereichs-Dialog wird nicht neu positioniert | `components/explore/controls/TimeRangeControl.vue` (`q-menu` mit `anchor`/`self`)  | Der Dialog wächst beim Moduswechsel nach unten über den Bildschirmrand; „Übernehmen“ ist bei ~800 px Höhe nicht erreichbar.                                                                    | Nach Moduswechsel `updatePosition()` des Menüs aufrufen oder Inhalt mit `max-height` scrollen. |
| „Titel anzeigen“ ohne Wirkung                   | `QdChartRenderer.vue` (`showTitle`-Prop, Standard `false`) vs. `params.show_title` | Das Control setzt `show_title`, der Renderer liest es nicht.                                                                                                                                   | `showTitle` aus `params.show_title` ableiten oder das Control entfernen.                       |
| Store-Schlüssel wird nur einmal gebildet        | `QdDashboard.vue` (`useDashboardViewStore(key.value)` im Setup)                    | Wechselt `dashboardId`/`slug` ohne Neuaufbau der Komponente, lädt derselbe Store das neue Dashboard unter altem Schlüssel. Die Demo setzt deshalb `:key="idOrSlug"`.                           | Schlüssel reaktiv machen (Store per `computed`) oder Neuaufbau dokumentiert erzwingen.         |
| Id und Slug ergeben verschiedene Stores         | `useDashboardViewStore(String(key))`                                               | `/dashboards/1` und `/dashboards/sales-overview` haben getrennte Zustände (Filter, Ergebnisse).                                                                                                | Nach dem Laden auf die numerische Id normalisieren.                                            |
| Ein einziger Explore-Store                      | `stores/explore.ts` (`defineStore('qd-explore')`)                                  | Zwei Builder auf einer Seite teilen den Zustand (Invariante E.9).                                                                                                                              | Store-Fabrik wie bei der Dashboard-Ansicht.                                                    |
| Technische Metriknamen in Chips und Sortierung  | `MetricControl.vue`, `OrderByControl.vue`                                          | Gespeicherte Metriken erscheinen als `total_revenue` statt „Total revenue“.                                                                                                                    | `metricMetaOf(dataset)` auch in den Controls verwenden.                                        |
| Beschriftungen in schmalen Kacheln              | `viz/pie/transformProps.ts`, `viz/pivot_table/PivotTable.vue`, Heatmap-Achsen      | Torten-Labels brechen in Zahlen um und werden abgeschnitten; Pivot-Tabelle läuft über; Heatmap blendet Achsenlabels aus.                                                                       | Labels ab Mindestbreite ausblenden, Pivot horizontal scrollbar, Heatmap-Labels drehen/kürzen.  |

---

## Teil G – Debugging

### G.1 Werkzeuge

| Werkzeug                                 | Wofür                                                                                                                                                                     |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vue Devtools → Pinia**                 | Stores `qd-explore`, `qd-dashboard-view-<key>`, `qd-charts`, `qd-datasets`, `qd-dashboards`. In der Dashboard-Ansicht zeigt `chartStates` den Zustand jeder Kachel.       |
| **Netzwerk-Tab**                         | Requests an `/api/v1/…`. Im Mock-Modus werden sie vom Service Worker beantwortet; Body und Antwort sind trotzdem sichtbar.                                                |
| **Reiter „Query“ im Builder**            | Pseudo-SQL aller Queries – zeigt Filter, Gruppierung, Sortierung, Limit, so wie das Backend sie versteht.                                                                 |
| **`window.__qdMock`** (Demo, Mock-Modus) | `reset()` stellt die Seed-Daten her; `use(...handlers)` installiert zusätzliche MSW-Handler zur Laufzeit, z. B. ein Fehlerszenario aus `@jentsch/mock-backend/scenarios`. |
| **`?mswReset=1`**                        | setzt die Mock-Daten beim Laden zurück.                                                                                                                                   |
| **Konsole**                              | Warnungen der Bibliothek beginnen mit `[@jentsch/quasar-dashboard]` (z. B. reparierte `position_json`).                                                                   |
| **Playwright-Trace**                     | bei fehlgeschlagenen E2E-Tests unter `test-results/playwright-artifacts`; ansehen mit `pnpm exec playwright show-trace <zip>`.                                            |

### G.2 Symptom → Ursache

| Symptom                                            | Wahrscheinliche Ursache                                           | Prüfe                                                                                           |
| -------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Kachel hängt in „Wird geladen“                     | Item nie sichtbar gemeldet oder Zustand nach Reset verloren       | `chartStates[id].visible`/`status`; wurde `requestChart` aufgerufen? `load()`-Reihenfolge (C.4) |
| Chart zeigt alte Daten nach Einstellungsänderung   | Antwort einer älteren Anfrage überschreibt neue                   | Rennen-Schutz (D.1) im betroffenen Pfad vorhanden?                                              |
| Vorschau wird bei Farbwechsel „veraltet“           | Control steht im Reiter „Daten“ oder `buildQuery` liest es        | `tab` im Control-Panel; Invariante E.4                                                          |
| Dashboard-Filter wirkt nicht auf einen Chart       | Scope, Dataset-Abgleich oder leerer Wert                          | Tooltip des Filter-Indikators (`rejected` mit Grund); `buildChartFilterState`                   |
| Legende/Optionen eines alten Typs bleiben sichtbar | ECharts mischt Optionen                                           | `notMerge` in `QdEChart.vue`; liefert `transformProps` alle Teile vollständig?                  |
| Text erscheint als `qd.explore…`                   | Schlüssel fehlt in einer Sprachdatei oder doppeltes `qd.`         | `i18n/en.ts`/`de.ts`; Schlüssel in der Plugin-Konfiguration ohne `qd.`                          |
| „API not available“                                | Store/Composable vor Plugin-Installation oder außerhalb der App   | Boot-Reihenfolge (B.1); Tests: `createTestContext()`                                            |
| `DataCloneError`                                   | `structuredClone` auf reaktivem Objekt                            | `clone()` verwenden (D.4)                                                                       |
| Unerwartete Frage „Ungespeicherte Änderungen“      | Query-Änderung bei `dirty`                                        | Teil F, erste Zeile                                                                             |
| Backend antwortet 422                              | unbekannte Spalte/Metrik, doppeltes Label, ungültiger Zeitbereich | Antwort-Body `message`; Reiter „Query“                                                          |

---

## Teil H – Wo ändere ich was?

| Aufgabe                                      | Dateien                                                                                                                           | Tests                                                                                                                                          |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Option eines bestehenden Chart-Typs ergänzen | `viz/<typ>/controlPanel.ts` (Control + Default), `viz/<typ>/transformProps.ts`, `i18n/en.ts`+`de.ts`                              | `test/unit/viz-types.test.ts`, ggf. Screenshot in `viz.browser.test.ts`                                                                        |
| Query-Bildung eines Typs ändern              | `viz/<typ>/buildQuery.ts` bzw. `viz/shared/xy.ts`, `viz/shared/query.ts`                                                          | Snapshot in `viz.test.ts`; Mock-Backend muss die Query verstehen (`engine.test.ts`)                                                            |
| Neuer Chart-Typ                              | [Eigenen Typ erstellen](08-visualisierungen/eigenen-typ-erstellen.md), Weg B                                                      | Unit + Browser + E2E                                                                                                                           |
| Neuer Control-Typ                            | `types/viz.ts` (`ControlType`), `ControlRenderer.vue`, ggf. eigene Komponente unter `components/explore/controls/`                | `controls.browser.test.ts`                                                                                                                     |
| Zahlen-/Datumsformat                         | `utils/format.ts` (`NUMBER_FORMATS`, `formatNumber`, …), `FormatSelect`                                                           | `utils.test.ts`                                                                                                                                |
| Verhalten nativer Filter                     | `utils/native-filters.ts` (rein!), `stores/dashboard-view.ts` (`applyFilters`)                                                    | `native-filters.test.ts`, `dashboard-view.test.ts`, `filters.spec.ts`                                                                          |
| Neuer Filtertyp                              | [Rezept](14-erweitern-und-mitwirken.md#neuer-typ-für-native-filter)                                                               | wie oben                                                                                                                                       |
| Raster/Layout/Undo                           | `utils/grid.ts`, `stores/dashboard-view.ts` (`mutate`, `updateLayout`), `DashboardGrid.vue`                                       | `dashboard-view-edit.test.ts`, `dashboard-edit.browser.test.ts`, `dashboards.spec.ts`                                                          |
| Warteschlange/Laden im Dashboard             | `stores/dashboard-view.ts` (`pump`, `execute`, `refreshChart`)                                                                    | `dashboard-view.test.ts`, `performance.spec.ts`                                                                                                |
| Neuer REST-Endpunkt                          | `api/endpoints/*.ts`, `api/index.ts`, Typen in `types/api.ts`, Handler in `mock-backend/src/handlers/`                            | `api.test.ts`, `handlers.test.ts`                                                                                                              |
| Fehlermeldungen                              | `api/errors.ts`, `components/common/error-message.ts`, `i18n` `qd.errors`                                                         | `api.test.ts`                                                                                                                                  |
| Texte                                        | `i18n/en.ts` + `de.ts`                                                                                                            | `i18n.test.ts` (Vollständigkeit)                                                                                                               |
| Öffentliche API (Exporte, Slots, Props)      | `index.ts`, Komponenten (`defineSlots`, `defineProps`); ADR + CHANGELOG + Handbuch                                                | `extensions.browser.test.ts`                                                                                                                   |
| Beispieldaten                                | `mock-backend/src/db/seed.ts`                                                                                                     | Seed-Konsistenz in `viz-types.test.ts`; Screenshots und Handbuch-Zahlen ggf. neu (`pnpm docs:screenshots`); Export für das Spring-Boot-Backend |
| Verhalten des Spring-Boot-Backends           | `backend/quasar-dashboard-backend/` ([Backend-Handbuch 7.5](../backend-handbuch/07-architektur-und-code.md#75-wo-ändere-ich-was)) | `./gradlew build` in `backend/`                                                                                                                |

---

## Teil I – Glossar: UI ↔ Code ↔ Superset

| In der UI                       | Im Code                                                     | In Superset                       |
| ------------------------------- | ----------------------------------------------------------- | --------------------------------- |
| Chart-Builder                   | `QdChartBuilder`, `useExploreStore`                         | Explore                           |
| Einstellungen eines Charts      | `ChartParams` (`params`)                                    | `form_data`                       |
| Visualisierungstyp              | `VizType`, `VizPlugin`                                      | `viz_type`, Viz-Plugin            |
| Reiter Daten / Anpassen         | `ControlTab` `'data'` / `'customize'`                       | Data / Customize                  |
| Metrik (eigene)                 | `AdhocMetric` mit `expressionType: 'SIMPLE'`                | Adhoc-Metric (SIMPLE)             |
| Gespeicherte Metrik             | `DatasetMetric`, in Params als `string`                     | Saved metric                      |
| Dimension / X-Achse             | `groupby`, `x_axis`, `columns`                              | groupby / x_axis                  |
| Zeitspalte                      | `granularity_sqla` → `QueryObject.granularity`              | `granularity_sqla`                |
| Time Grain                      | `time_grain_sqla` → `QueryObject.time_grain`                | `time_grain_sqla`                 |
| Zeitbereich                     | `time_range`                                                | `time_range`                      |
| Filter (im Chart)               | `adhoc_filters` → `QueryFilter[]`                           | `adhoc_filters`                   |
| Abfrage                         | `QueryContext` / `QueryObject`                              | `QueryContext` / `QueryObject`    |
| Dashboard-Layout                | `position_json` (`DashboardPosition`)                       | `position_json` (andere Struktur) |
| Dashboard-Filter                | `NativeFilter`, `json_metadata.native_filter_configuration` | Native filters                    |
| Wirkung eines Dashboard-Filters | `ExtraFormData`                                             | `extra_form_data`                 |
| Geltungsbereich                 | `scope.excluded`                                            | scope                             |
| Leerer Wert `∅`                 | `NULL_LABEL` (`utils/format.ts`)                            | `<NULL>`                          |

Abweichungen vom echten Superset (JSON statt Rison, JSON-Objekte statt JSON-Strings, eigene
`position_json`-Struktur) sind in [Backend-Anbindung](11-backend-anbindung.md) beschrieben.

---

## Teil J – Selbsttest

Wer die folgenden Fragen ohne Nachschlagen beantworten kann, kennt den Code gut genug für eigene
Änderungen.

<details>
<summary>1. Warum wird eine Chart-Vorschau beim Ändern des Farbschemas nicht „veraltet“?</summary>

`stale` vergleicht `dataPart()` – die serialisierten Parameter **ohne** die Controls des Reiters
„Anpassen“ (`customizeControls`). Das Farbschema steht dort. Siehe C.1.

</details>

<details>
<summary>2. Ein Dashboard hat 20 Charts. Wie viele Abfragen starten beim Öffnen?</summary>

Nur für Items im oder nahe am sichtbaren Bereich (`IntersectionObserver`, 200 px Rand), und davon
höchstens 6 gleichzeitig (`MAX_PARALLEL_REQUESTS`); der Rest wartet in `queue`. Siehe C.5.

</details>

<details>
<summary>3. Wo wird entschieden, ob ein Dashboard-Filter auf einen Chart wirkt, und warum ist das eine reine Funktion?</summary>

In `buildChartFilterState()` (`utils/native-filters.ts`). Rein, damit Scope-, Dataset- und
Pflichtfilter-Regeln ohne DOM und ohne Server testbar sind und Filter-Indikator, Abfrage und
`applyFilters` garantiert dieselbe Entscheidung verwenden. Siehe C.6.

</details>

<details>
<summary>4. Was passiert, wenn eine Antwort ankommt, nachdem der Nutzer schon eine neue Abfrage gestartet hat?</summary>

Sie wird verworfen: Nach dem `await` prüft der Code `controller !== c` und kehrt zurück. Selbst wenn
`abort()` zu spät kam, überschreibt die alte Antwort nichts. Siehe D.1.

</details>

<details>
<summary>5. Warum setzt <code>load()</code> den Dashboard-Store zuerst komplett zurück?</summary>

Der Store überlebt Routenwechsel. Ohne Reset würde das alte Dashboard sofort gerendert; seine Items
melden sich als sichtbar, ihr Observer trennt sich, und das spätere Zurücksetzen der Zustände ließe sie
dauerhaft in „Wird geladen“. Siehe C.4 und ADR-023.

</details>

<details>
<summary>6. Wie kommt die Tabelle mit Server-Paginierung an die Dashboard-Filter?</summary>

`QdChartRenderer` stellt die `ExtraFormData` per `provide(QD_VIZ_EXTRA)` bereit; `TableChart.vue`
liest sie mit `inject` und baut daraus seine Seitenabfragen. Siehe C.9.

</details>

<details>
<summary>7. Du fügst einer Visualisierung die Option „Achse beginnt bei 0“ hinzu. In welchen Reiter gehört sie, und was musst du prüfen?</summary>

Sie ändert nur die Darstellung → Reiter „Anpassen“ (`tab: 'customize'`). Prüfen: `buildQuery` darf sie
nicht lesen (E.4), `transformProps` setzt sie um, Standardwert in `defaults`, Texte in `en.ts` und
`de.ts`, Unit-Test für `transformProps`. Siehe Teil H.

</details>

<details>
<summary>8. Warum hängt die Bibliothek zur Laufzeit vom Mock-Backend ab, obwohl das verboten ist?</summary>

Nur die abhängigkeitsfreie Zeitbereichs-Grammatik `@jentsch/mock-backend/shared/time-range` ist
erlaubt und wird in die Bibliothek gebündelt, damit Vorschau und Backend exakt gleich rechnen. Alle
anderen Importe verbietet ESLint. Siehe A.3.

</details>
