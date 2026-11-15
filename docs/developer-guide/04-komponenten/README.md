# 4. Komponenten – Übersicht

## 4.1 Öffentliche Seitenkomponenten

| Komponente         | Zweck                                                | Wichtigste Props                                         | Events                                                              | Kapitel                                         |
| ------------------ | ---------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------- |
| `QdDatasetBrowser` | Datasets suchen, filtern, sortieren                  | `pageSize?`                                              | `select(id)`, `create-chart(id)`                                    | [Datasets](datasets.md)                         |
| `QdDatasetPreview` | Spalten, Metriken und Rohdaten eines Datasets        | `datasetId`                                              | `create-chart(id)`                                                  | [Datasets](datasets.md)                         |
| `QdChartList`      | Gespeicherte Charts verwalten                        | `pageSize?`, `readonly?`                                 | `edit(id)`, `create()`, `duplicated(chart)`, `deleted(id)`          | [Renderer & Liste](chart-renderer-und-liste.md) |
| `QdChartBuilder`   | Charts erstellen/bearbeiten („Explore“)              | `chartId?`, `datasetId?`, `vizType?`                     | `saved(chart)`, `leave-request()`                                   | [Chart-Builder](chart-builder.md)               |
| `QdChartRenderer`  | Einen Chart darstellen (selbstladend oder gesteuert) | `chartId?` bzw. `params` + `results`                     | `retry()`                                                           | [Renderer & Liste](chart-renderer-und-liste.md) |
| `QdDashboardList`  | Dashboards verwalten                                 | `pageSize?`, `readonly?`                                 | `open(ref)`, `edit(ref)`, `created(dashboard)`                      | [Dashboards](dashboards.md)                     |
| `QdDashboard`      | Dashboard anzeigen und bearbeiten                    | `dashboardId?`/`slug?`, `edit?`, `editable?`, `syncUrl?` | `open-chart(id)`, `loaded`, `saved`, `edit-change`, `leave-request` | [Dashboards](dashboards.md)                     |

Interne Komponenten (Controls, Raster, Dialoge, Filterleiste …) sind in den jeweiligen Kapiteln und
unter [Interne Bausteine](interne-bausteine.md) beschrieben.

## 4.2 Gemeinsame Konventionen

### Navigation über Events

Keine Komponente navigiert selbst. Sie emittiert Events mit IDs, und die App leitet weiter:

```vue
<qd-chart-list @edit="(id) => router.push({ name: 'explore', query: { chart: id } })" />
```

Das hält die Bibliothek unabhängig von Routing-Struktur, Layout und Berechtigungskonzept der App.

### Zustände: Laden, Fehler, leer

Jede datenladende Komponente zeigt einheitliche Zustände:

| Zustand         | Darstellung                          | `data-testid`                       |
| --------------- | ------------------------------------ | ----------------------------------- |
| Laden (Listen)  | `QSkeleton`-Zeilen                   | `qd-loading`                        |
| Laden (Charts)  | Overlay mit Spinner                  | `qd-loading`                        |
| Fehler (Listen) | rotes Banner mit „Erneut versuchen“  | `qd-list-error`                     |
| Fehler (Charts) | Fehlerkarte mit Retry-Button         | `qd-chart-error`, `qd-retry`        |
| Leeres Ergebnis | Illustration + Text (+ Primäraktion) | `qd-empty-result`, `qd-empty-state` |

Globale Aktionen (Speichern, Löschen) melden Erfolg und Fehler per Quasar `Notify` (`positive` /
`negative`).

### Ungespeicherte Änderungen

`QdChartBuilder` und `QdDashboard` (Bearbeitungsmodus) erkennen ungespeicherte Änderungen:

- **Mit vue-router:** Ein globaler `beforeEach`-Guard fragt per Dialog nach (`qd-leave-confirm` /
  `qd-leave-cancel`). Schreibt `QdDashboard` nur die angewendeten Filter in die URL
  (`?native_filters=`), fragt er nicht (`useDirtyGuard(…, { ignoreQueryKeys: ['native_filters'] })`).
- **Was zählt als Änderung?** Ein neuer Chart erst, wenn außer dem Dataset etwas eingestellt oder ein
  Name vergeben wurde. Im Dashboard schließt das Grid Lücken eines gespeicherten Layouts beim Öffnen
  des Bearbeitungsmodus; das gilt nicht als Änderung.
- **Tab schließen / neu laden:** Der Browser zeigt seinen `beforeunload`-Dialog.
- **Ohne Router:** Die Komponente emittiert `leave-request`, und die App entscheidet selbst.

### `data-testid`

Jedes interaktive Element trägt ein `data-testid` mit Präfix `qd-`. Bei Quasar-Eingabefeldern
(`QInput`, `QSelect`) landet das Attribut auf dem **nativen** `<input>`. Für Klicks auf ein `QSelect`
nimmst du deshalb das umgebende Feld:

```ts
await page
  .getByTestId('qd-input-x_axis')
  .locator('xpath=ancestor::label[contains(@class, "q-field")]')
  .click()
```

### Größe

Seitenkomponenten passen sich der Breite ihres Containers an. `QdChartBuilder` und `QdChartRenderer`
brauchen zusätzlich eine definierte Höhe (Flex-Container oder feste Höhe).

### Responsives Verhalten

| Komponente        | unter `md` (< 1024 px)                                  | unter `sm` (< 600 px)                     |
| ----------------- | ------------------------------------------------------- | ----------------------------------------- |
| `QdChartBuilder`  | Tabs (Dataset / Controls / Vorschau) statt drei Spalten | –                                         |
| `QdDashboard`     | Filterleiste eingeklappt                                | Raster einspaltig gestapelt (nur Anzeige) |
| `QdDashboardList` | Karten in voller Breite                                 | –                                         |

## 4.3 Typisierung in Templates

Bei lokalem Import sind Props und Events typisiert:

```vue
<script setup lang="ts">
import { QdDashboard, type Dashboard } from '@jentsch/quasar-dashboard'

function onLoaded(d: Dashboard) {
  document.title = d.dashboard_title
}
</script>

<template>
  <qd-dashboard :dashboard-id="1" @loaded="onLoaded" />
</template>
```
