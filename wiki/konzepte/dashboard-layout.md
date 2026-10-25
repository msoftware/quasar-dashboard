---
typ: konzept
quellen:
  - docs/backend-handbuch/13-implementierungsdetails.md (13.7, 13.9)
  - docs/DECISIONS.md (ADR-008, ADR-018)
  - docs/backend-handbuch/01-ueberblick.md (1.6)
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/dashboard/Positions.java
  - packages/mock-backend/src/handlers/dashboards.ts
aktualisiert: 2026-10-25
tags: [dashboard, layout, json]
---

# Dashboard-Layout (`position_json`, `json_metadata`)

Wie ein Dashboard seine Kacheln speichert und wie Charts mit Dashboards verknüpft sind.

## `position_json`

```json
{
  "version": 1,
  "columns": 12,
  "rowHeight": 50,
  "items": [
    { "id": "chart-4", "type": "chart", "chartId": 4 },
    { "id": "md-1", "type": "markdown", "markdown": "# Titel" }
  ],
  "layout": [{ "i": "chart-4", "x": 0, "y": 0, "w": 6, "h": 8, "minW": 2, "minH": 2 }]
}
```

Gültig ist ein Layout mit `version` 1, `columns` 12 oder 24, numerischer `rowHeight`, Layout-Einträgen
mit `i` und ganzzahligen `x`, `y` ≥ 0 sowie `w`, `h` ≥ 1 und Kacheln vom Typ `chart` (numerische
`chartId`) oder `markdown` (beliebiger String, auch leer)
([Positions.java](../../backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/dashboard/Positions.java),
[dashboards.ts](../../packages/mock-backend/src/handlers/dashboards.ts)).

## Verknüpfung Chart ↔ Dashboard

- `dashboards` in `POST/PUT /chart` ist **additiv**: Das Backend hängt die Chart-Kachel unten an jedes
  neue Dashboard an, Big Number 3×4, andere Charts 6×8 (ADR-008). Ist die ID `chart-<id>` schon
  vergeben, wird `-2`, `-3` … angehängt.
- `Chart.dashboards` und `Dashboard.charts` werden aus den Kacheln **abgeleitet**. Das Java-Backend
  spiegelt sie in der Tabelle `qd_dashboard_chart`, die es bei jedem Speichern neu schreibt (BE-18).
- Löschen eines Charts entfernt Kachel, Layout-Eintrag, Eintrag in `timed_refresh_immune_slices` und
  die ID aus allen Filter-Scopes (`excluded`).

## `json_metadata`

Standard: `refresh_frequency` 0, leere `native_filter_configuration`, `color_scheme` null, leere
`timed_refresh_immune_slices`. Updates werden flach auf den Bestand gemischt. Die Filterkonfiguration
speichert die UI sofort über `PUT /dashboard/{id}/filters`, alle anderen Eigenschaften erst mit
„Speichern“ (ADR-018). Aufbau der Filter: [Native Filter](native-filter.md).

## In der Oberfläche

`DashboardGrid.vue` ist die einzige Komponente, die `grid-layout-plus` importiert. Jede Drag- oder
Resize-Aktion ist ein Undo-Schritt, Kacheln lassen sich per Tastatur verschieben, unter 600 px
Viewport-Breite werden sie gestapelt (ADR-018).

Die Bibliothek kompaktiert jedes Layout, das sie bekommt, und meldet das wie ein Ziehen. Diese
Meldung trägt `{ record: false }`: kein Undo-Schritt, und solange der Entwurf unverändert ist, auch
keine ungespeicherte Änderung (der Store führt eine kompaktierte `baselinePosition`). Ein
gespeichertes Layout mit Lücken löste vorher beim Verlassen die Frage „Ungespeicherte Änderungen“ aus
([Testlauf 2026-10](../analysen/manueller-testlauf-2026-10.md),
[dashboard-view.ts](../../packages/dashboard/src/stores/dashboard-view.ts)).

## Speicherung im Java-Backend

- `DashboardRepository` leitet `charts` bei jedem Lesen aus `position_json` ab und schreibt
  `qd_dashboard_chart` bei jedem Speichern komplett neu (`DELETE` und `INSERT` je Chart).
- `qd_dashboard_chart.chart_id` hat keinen Fremdschlüssel, weil `position_json` auf gelöschte
  Charts zeigen kann; `dashboard_id` kaskadiert.
- Teil-Updates mischen `json_metadata` flach: Schlüssel aus dem Body ersetzen gleichnamige
  vollständig. `params.viz_type` wird bei jedem Schreiben eines Charts auf `viz_type` gesetzt.

Mehr: [Metadaten-Speicher](metadaten-speicher.md), [Kap. 13.9](../../docs/backend-handbuch/13-implementierungsdetails.md).

## Siehe auch

- [REST-Vertrag](rest-vertrag.md)
- [Auto-Refresh](auto-refresh.md)
- [Native Filter](native-filter.md)
- [Dashboard-Bibliothek](../entitaeten/dashboard-bibliothek.md)
