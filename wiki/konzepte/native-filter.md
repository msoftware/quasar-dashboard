---
typ: konzept
quellen:
  - docs/developer-guide/02-architektur.md (2.5)
  - docs/developer-guide/09-native-filter-und-refresh.md
  - docs/DECISIONS.md (ADR-008, ADR-018)
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/dashboard/Positions.java
aktualisiert: 2026-10-21
tags: [dashboard, filter]
---

# Native Filter

Dashboard-weite Filter (Superset-Begriff), die auf mehrere Charts gleichzeitig wirken.

## Konfiguration

Gespeichert in `json_metadata.native_filter_configuration`. Jeder Eintrag braucht mindestens `id`,
`name`, `filterType`, ein Array `targets` und ein Objekt `scope` mit dem Array `excluded`
(ausgenommene Chart-IDs). Beide Backends prüfen diese Struktur
([Positions.java](../../backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/dashboard/Positions.java)).

## Wirkung auf die Charts

- Der Dashboard-Store verrechnet die aktiven Filter je Chart zu `ExtraFormData`: Scope, passendes
  Dataset, Pflichtfilter. Das Viz-Plugin bekommt sie in `buildQuery(params, extra)`
  ([Entwicklerhandbuch 2.5](../../docs/developer-guide/02-architektur.md)).
- Filter auf Spalten, die ein Dataset nicht hat, kommen als `isExtra` an und landen in
  `rejected_filters`, statt die Abfrage scheitern zu lassen (ADR-008).
- Filterwerte für Auswahllisten liefert `GET /dataset/{id}/column/{name}/values`. Der zusätzliche
  Parameter `filters` schränkt sie ein (kaskadierende Filter), `NULL` wird nicht geliefert.
- Filter mit „Ersten Wert als Standard“ werden geladen, bevor das Dashboard angezeigt wird, damit
  verzögert geladene Charts gleich mit dem endgültigen Filterzustand abfragen (ADR-018).
- Der Filterzustand steht in der URL (`native_filters`), abschaltbar mit `:sync-url="false"`.

**Offen:** Kapitel 9 des Entwicklerhandbuchs (Filtertypen, Refresh) ist noch nicht eingelesen.

## Siehe auch

- [Dashboard-Layout](dashboard-layout.md)
- [Query-Engine](query-engine.md)
