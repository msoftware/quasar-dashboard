# Dashboards: `QdDashboardList` und `QdDashboard`

## `QdDashboardList`

Übersicht aller Dashboards als Karten oder Tabelle.

```vue
<qd-dashboard-list
  :page-size="12"
  @open="(d) => router.push({ name: 'dashboard', params: { idOrSlug: d.slug ?? d.id } })"
  @edit="
    (d) =>
      router.push({ name: 'dashboard', params: { idOrSlug: d.slug ?? d.id }, query: { edit: '1' } })
  "
  @created="
    (d) =>
      router.push({ name: 'dashboard', params: { idOrSlug: d.slug ?? d.id }, query: { edit: '1' } })
  "
/>
```

### Props und Events

| Name       | Art   | Typ                                | Beschreibung                                             |
| ---------- | ----- | ---------------------------------- | -------------------------------------------------------- |
| `pageSize` | Prop  | `number` (12)                      | Einträge pro Seite                                       |
| `readonly` | Prop  | `boolean` (`false`)                | Nur-Lese-Modus für Nutzer ohne Schreibrecht, siehe unten |
| `open`     | Event | `{ id: Id; slug: string \| null }` | Dashboard öffnen                                         |
| `edit`     | Event | `{ id: Id; slug: string \| null }` | Dashboard im Bearbeitungsmodus öffnen                    |
| `created`  | Event | `Dashboard`                        | nach „Neues Dashboard“                                   |

> Navigiere bevorzugt über den **Slug**, sofern vorhanden: Er ergibt sprechende, stabile URLs.

### Slots

| Slot      | Props                              | Inhalt                                                                |
| --------- | ---------------------------------- | --------------------------------------------------------------------- |
| `actions` | `{ dashboard: DashboardListItem }` | eigene Buttons je Dashboard, nach den eingebauten (Karte und Tabelle) |

```vue
<qd-dashboard-list @open="open">
  <template #actions="{ dashboard }">
    <q-btn flat round dense icon="share" aria-label="Teilen" @click="share(dashboard.id)" />
  </template>
</qd-dashboard-list>
```

### Verhalten

- **Ansicht:** Karten oder Tabelle. Die Wahl wird je Browser in `localStorage`
  (`qd-dashboard-list-view`) gespeichert.
- **Suche:** `{ col: 'dashboard_title', opr: 'ct' }`
- **Filter „Nur veröffentlichte“:** `{ col: 'published', opr: 'eq', value: true }`
- **Sortierung:** zuletzt geändert (absteigend) oder Titel (aufsteigend). Paginierung serverseitig.
- **Aktionen je Dashboard:**
  - **Öffnen**, **Bearbeiten**
  - **Duplizieren** – „Kopie von <Titel>“, Layout und Metadaten werden kopiert, Slug leer, unveröffentlicht
  - **Veröffentlichen umschalten** – optimistisch: sofort sichtbar, bei Serverfehler zurückgerollt
  - **Löschen** – mit Bestätigung; die Charts bleiben erhalten
- **Neues Dashboard:** Dialog mit Titel (Pflicht) und optionalem Slug (`^[a-z0-9-]{1,255}$`, eindeutig;
  der Server antwortet bei Konflikt mit 409).
- **Nur-Lese-Modus (`readonly`):** für Nutzer, die Dashboards nur ansehen dürfen. Es fehlen „Neues
  Dashboard“ und je Dashboard Bearbeiten, Duplizieren, Veröffentlichen und Löschen; es bleibt
  **Öffnen**. Der Leerzustand bietet kein Anlegen an. Suche, Filter, Sortierung, Ansicht und der
  Slot `actions` bleiben. Die Prop blendet nur Bedienelemente aus: Die Rechte setzt das Backend
  durch. Das Gegenstück an `QdDashboard` ist `:editable="false"`.

```vue
<qd-dashboard-list :readonly="!session.isEditor" @open="open" @edit="edit" />
```

### `data-testid`

`qd-dashboard-list`, `qd-dashboard-search`, `qd-dashboard-published-filter`, `qd-dashboard-sort`,
`qd-dashboard-view-cards`, `qd-dashboard-view-list`, `qd-dashboard-new`, `qd-dashboard-cards`,
`qd-dashboard-card-<id>`, `qd-dashboard-link`, `qd-dashboard-table`, `qd-dashboard-open`,
`qd-dashboard-edit-action`, `qd-dashboard-duplicate`, `qd-dashboard-toggle-published`,
`qd-dashboard-delete`, `qd-create-dashboard`, `qd-create-dashboard-title`,
`qd-create-dashboard-slug`, `qd-create-dashboard-save`.

---

## `QdDashboard`

Zeigt ein Dashboard an und bearbeitet es. Die Komponente vereint Kopfzeile, Filterleiste, Raster,
Bearbeitungsmodus und Auto-Refresh.

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Titel [Entwurf] [Bearbeitungsmodus]   ⟳  ⟲ 30 s  [Bearbeiten]  ⋮         │
├──────────────┬───────────────────────────────────────────────┬───────────┤
│ Filterleiste │ Raster (12 Spalten, Zeilenhöhe 50 px)         │ Elemente  │
│ (einklappbar)│ ┌─────────────┐┌──────┐                       │ (nur im   │
│ Region  [▾]  │ │ Chart-Item  ││ BigNr│                       │ Edit-     │
│ Zeitraum[…]  │ └─────────────┘└──────┘                       │ Modus)    │
│ [Anwenden]   │ ┌──────────────────────┐                      │           │
│              │ │ Markdown-Item        │                      │           │
└──────────────┴───────────────────────────────────────────────┴───────────┘
```

### Verwendung

```vue
<!-- per ID oder per Slug -->
<qd-dashboard :dashboard-id="1" />
<qd-dashboard slug="sales-overview" />

<!-- direkt im Bearbeitungsmodus, ohne URL-Synchronisierung der Filter -->
<qd-dashboard slug="sales-overview" edit :sync-url="false" />

<!-- nur Ansicht, kein Bearbeiten erlaubt (z. B. Leserollen) -->
<qd-dashboard slug="sales-overview" :editable="false" />
```

### Props

| Prop          | Typ              | Standard | Beschreibung                                                                        |
| ------------- | ---------------- | -------- | ----------------------------------------------------------------------------------- |
| `dashboardId` | `Id \| null`     | `null`   | Dashboard per ID                                                                    |
| `slug`        | `string \| null` | `null`   | Dashboard per Slug (wenn keine ID)                                                  |
| `edit`        | `boolean`        | `false`  | nach dem Laden direkt in den Bearbeitungsmodus                                      |
| `editable`    | `boolean`        | `true`   | Bearbeiten erlauben (Schaltfläche sichtbar)                                         |
| `syncUrl`     | `boolean`        | `true`   | angewendete Filter im Query-Parameter `native_filters` halten (benötigt vue-router) |

Ändern sich `dashboardId`/`slug`, lädt die Komponente neu. Empfehlung: `:key="idOrSlug"` an der
Komponente setzen, damit jedes Dashboard eine frische Instanz bekommt.

### Events

| Event           | Payload     | Wann                                                       |
| --------------- | ----------- | ---------------------------------------------------------- |
| `loaded`        | `Dashboard` | nach dem Laden                                             |
| `saved`         | `Dashboard` | nach dem Speichern im Bearbeitungsmodus                    |
| `edit-change`   | `boolean`   | Bearbeitungsmodus betreten/verlassen (z. B. für `?edit=1`) |
| `open-chart`    | `Id`        | Item-Menü „Im Builder öffnen“                              |
| `leave-request` | –           | Verlassen mit ungespeicherten Änderungen wurde versucht    |

### Slots

Eigene Aktionen ergänzen die eingebauten; diese lassen sich weder entfernen noch umsortieren
(ADR-024). Menüeinträge sind `<q-item clickable>`; die Bibliothek setzt einen Trenner davor.

| Slot             | Props                                                  | Ort                                                  |
| ---------------- | ------------------------------------------------------ | ---------------------------------------------------- |
| `header-actions` | `{ dashboard: Dashboard; editMode: boolean }`          | Kopfzeile, vor dem ⋮-Menü                            |
| `menu`           | `{ dashboard: Dashboard }`                             | ⋮-Menü der Kopfzeile, nach den eingebauten Einträgen |
| `item-menu`      | `ChartItemMenuSlotProps` (`{ item, chart, editMode }`) | Menü jedes Chart-Items, nach „Vollbild“              |

```vue
<script setup lang="ts">
import type { ChartItemMenuSlotProps, Dashboard } from '@jentsch/quasar-dashboard'

function exportPdf(d: Dashboard) {
  /* … */
}
function comment({ chart }: ChartItemMenuSlotProps) {
  /* chart ist null, wenn der Chart gelöscht wurde */
}
</script>

<template>
  <qd-dashboard :dashboard-id="id">
    <template #header-actions="{ dashboard, editMode }">
      <q-btn
        v-if="!editMode"
        flat
        icon="picture_as_pdf"
        label="PDF"
        @click="exportPdf(dashboard)"
      />
    </template>
    <template #menu="{ dashboard }">
      <q-item v-close-popup clickable @click="share(dashboard)">
        <q-item-section>Teilen</q-item-section>
      </q-item>
    </template>
    <template #item-menu="props">
      <q-item v-close-popup clickable :disable="!props.chart" @click="comment(props)">
        <q-item-section>Kommentieren</q-item-section>
      </q-item>
    </template>
  </qd-dashboard>
</template>
```

### Ansichtsmodus

- **Kopfzeile:** Titel, Badge „Entwurf“ (unveröffentlicht), „Jetzt aktualisieren“, Auto-Refresh-Menü
  (`RefreshMenu`), „Bearbeiten“ und ein Menü mit „Alle neu laden“ und „Vollbild“ (Fullscreen-API).
- **Filterleiste:** links, einklappbar (unter `md` standardmäßig eingeklappt). Details in
  [Native Filter](../09-native-filter-und-refresh.md).
- **Raster:** 12 Spalten, Zeilenhöhe 50 px, Abstand 8 px. Unter 600 px Viewport-Breite werden die
  Items einspaltig gestapelt; das gespeicherte Layout bleibt dabei unverändert.
- **Lazy Loading:** Ein Chart-Item fordert seine Daten erst an, wenn es in die Nähe des sichtbaren
  Bereichs kommt (`IntersectionObserver`, `rootMargin: 200px`). Bis dahin zeigt es „Wird geladen“.
- **Warteschlange:** Höchstens 6 `/chart/data`-Requests laufen parallel
  (`MAX_PARALLEL_REQUESTS`).
- **Farbschema:** Das Dashboard-Farbschema (`json_metadata.color_scheme`) überschreibt das der Charts.

### Chart-Item (`DashboardChartItem`)

Kopfzeile mit Titel (Titel-Überschreibung oder `slice_name`), Filter-Indikator und Menü:

| Menüpunkt                    | Wirkung                                                      |
| ---------------------------- | ------------------------------------------------------------ |
| Neu laden                    | Query mit `force: true`                                      |
| CSV exportieren              | aktueller Query-Kontext **inklusive nativer Filter**         |
| Daten anzeigen               | Dialog mit Ergebnistabelle (Tabellen-Alternative zum Canvas) |
| Im Builder öffnen            | Event `open-chart(chartId)`                                  |
| Vollbild                     | Chart im Vollbild-Dialog                                     |
| Titel überschreiben _(Edit)_ | Dialog; leerer Wert entfernt die Überschreibung              |
| Entfernen _(Edit)_           | Item aus dem Layout entfernen                                |
| _eigene Einträge_            | Slot `item-menu` von `QdDashboard`                           |

Zustände des Items:

| Status                      | Anzeige                                                                 |
| --------------------------- | ----------------------------------------------------------------------- |
| `idle`, `queued`, `loading` | „Wird geladen“                                                          |
| `blocked`                   | „Bitte Filter … setzen“ (Pflichtfilter ohne Wert, `qd-required-filter`) |
| `missing`                   | „Chart nicht gefunden“ mit Entfernen-Aktion (`qd-chart-missing`)        |
| `error`                     | Fehlerkarte mit Retry                                                   |
| `success`                   | Visualisierung                                                          |

### Bearbeitungsmodus

„Bearbeiten“ (`qd-dashboard-edit`) erzeugt Entwürfe von Layout, Metadaten und Eigenschaften. Alle
Änderungen wirken nur auf den Entwurf, bis „Speichern“ sie mit einem `PUT /dashboard/{id}` überträgt.
„Verwerfen“ stellt den gespeicherten Stand wieder her. Auto-Refresh ist im Bearbeitungsmodus pausiert.

| Funktion               | Bedienung                                                                     | Store-Aktion                               |
| ---------------------- | ----------------------------------------------------------------------------- | ------------------------------------------ |
| Chart hinzufügen       | Elemente-Panel: Klick oder Ziehen ins Raster                                  | `addChart(chartId, at?)`                   |
| Markdown hinzufügen    | Tab „Layout-Elemente“: Klick oder Ziehen                                      | `addMarkdown(text, at?)`                   |
| Verschieben            | Ziehen am Griff (`qd-drag-handle`) oder Pfeiltasten auf dem fokussierten Item | `updateLayout()` / `nudge()`               |
| Größe ändern           | Ecke unten rechts oder Shift+Pfeiltasten                                      | `updateLayout()` / `nudge()`               |
| Rückgängig/Wiederholen | Buttons, Strg+Z / Strg+Y (Strg+Shift+Z) – mind. 20, bis 50 Schritte           | `undo()` / `redo()`                        |
| Markdown bearbeiten    | Doppelklick oder Stift-Symbol: Editor mit Live-Vorschau                       | `updateItem(id, { markdown, background })` |
| Eigenschaften          | Titel, Slug, Beschreibung, veröffentlicht, Farbschema, Standard-Refresh       | `updateProperties()` / `updateMetadata()`  |
| Filter verwalten       | Dialog; speichert **sofort** per `PUT /dashboard/{id}/filters`                | `saveFilters()`                            |
| Speichern / Verwerfen  | `qd-dashboard-save` / `qd-dashboard-discard`                                  | `save()` / `discardEdit()`                 |

Neue Items bekommen Standardgrößen: Chart `6×8`, Big Number `3×4`, Markdown `4×4` (Minimum `2×2`).

### Markdown-Items

- Rendering: `markdown-it` (`html: false`, `linkify: true`, `breaks: true`), danach **immer**
  `DOMPurify.sanitize`. Erst dann gelangt das HTML per `v-html` in den DOM; das ist die einzige
  `v-html`-Stelle der Bibliothek.
- Links bekommen `target="_blank" rel="noopener noreferrer"`. `javascript:`-URLs werden entfernt.
- Hintergrund: `card` (mit Rahmen) oder `transparent`.

### URL-Zustand der Filter

Mit `syncUrl` (Standard) und vue-router schreibt das Dashboard die **angewendeten** Filterwerte als
JSON in `?native_filters=…` und stellt sie beim Laden wieder her. So lassen sich gefilterte Ansichten
als Link teilen.

### Store der Ansicht

`QdDashboard` erzeugt bzw. verwendet `useDashboardViewStore(dashboardId ?? slug)` und stellt ihn für
alle Unterkomponenten per `provide(QD_DASHBOARD_VIEW)` bereit (`useDashboardView()` in
`components/dashboard/context.ts`). Eigene Erweiterungen innerhalb des Dashboards greifen so auf
denselben Zustand zu. Details: [Stores › useDashboardViewStore](../06-stores.md#usedashboardviewstore).

### Interne Komponenten

| Komponente                                                                  | Aufgabe                                                                                                                                                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DashboardGrid`                                                             | **einziger** Importeur von `grid-layout-plus`; Drag/Resize, Tastatursteuerung, Drop externer Elemente, Stapelung auf schmalen Viewports. Emittiert `update:layout` erst am Ende einer Interaktion (ein Undo-Schritt); schließt das Raster nur Lücken eines übergebenen Layouts, trägt das Event `{ record: false }` (kein Undo-Schritt, keine Änderung). |
| `DashboardChartItem`                                                        | Chart-Kachel inkl. Menü, Lazy Loading, Zustände                                                                                                                                                                                                                                                                                                          |
| `DashboardMarkdownItem` / `MarkdownView` / `MarkdownEditorDialog`           | Markdown-Kachel, sicheres Rendering, Editor                                                                                                                                                                                                                                                                                                              |
| `ElementsPanel`                                                             | durchsuchbare Chart-Liste und Layout-Elemente; Drag-Quelle (`application/x-qd-dashboard-element`)                                                                                                                                                                                                                                                        |
| `DashboardPropertiesDialog`                                                 | Eigenschaften und Metadaten                                                                                                                                                                                                                                                                                                                              |
| `RefreshMenu`                                                               | Intervallauswahl, „Zuletzt aktualisiert“, benutzerdefiniertes Intervall (≥ 10 s)                                                                                                                                                                                                                                                                         |
| `ChartDataDialog`                                                           | Tabellenansicht der Chart-Daten                                                                                                                                                                                                                                                                                                                          |
| `CreateDashboardDialog`, `DashboardActions`                                 | Neu-Dialog und Aktionsleiste der Liste                                                                                                                                                                                                                                                                                                                   |
| `FilterBar`, `NativeFilterControl`, `FilterConfigDialog`, `FilterIndicator` | Native Filter                                                                                                                                                                                                                                                                                                                                            |

### `data-testid` (Auswahl)

`qd-dashboard`, `qd-dashboard-title`, `qd-edit-badge`, `qd-dashboard-edit`, `qd-dashboard-save`,
`qd-dashboard-discard`, `qd-undo`, `qd-redo`, `qd-dashboard-properties`,
`qd-dashboard-manage-filters`, `qd-dashboard-menu`, `qd-dashboard-reload-all`,
`qd-dashboard-fullscreen`, `qd-dashboard-grid`, `qd-item-<itemId>`, `qd-item-menu`,
`qd-item-reload`, `qd-item-csv`, `qd-item-view-data`, `qd-item-open-builder`,
`qd-item-override-title`, `qd-item-remove`, `qd-elements-panel`, `qd-element-chart-<id>`,
`qd-element-markdown`, `qd-markdown-editor`, `qd-refresh-interval`, `qd-refresh-option-<s>`,
`qd-last-refreshed`, `qd-dashboard-empty`.
