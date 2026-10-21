---
typ: konzept
quellen:
  - docs/developer-guide/09-native-filter-und-refresh.md (9.2, 9.3)
  - docs/DECISIONS.md (ADR-018)
  - packages/dashboard/src/composables/useAutoRefresh.ts
  - packages/dashboard/src/keys.ts
  - packages/dashboard/src/components/dashboard/refresh.ts
  - packages/dashboard/src/stores/dashboard-view.ts
  - packages/dashboard/src/utils/csv.ts
aktualisiert: 2026-10-21
tags: [dashboard, refresh, export]
---

# Auto-Refresh

Dashboards laden ihre Charts in einem festen Takt neu. Dieses Konzept beschreibt Auswahl, Taktung
und Ausnahmen, dazu den CSV-Export aus Dashboards
([Entwicklerhandbuch, Kap. 9.2 und 9.3](../../docs/developer-guide/09-native-filter-und-refresh.md)).

## Verhalten

| Aspekt            | Verhalten                                                                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auswahl           | „Nicht aktualisieren“, die Intervalle aus `refreshIntervals` (Standard 10 s, 30 s, 1 min, 5 min, 30 min, 1 h, 6 h, 12 h, 24 h) oder „Benutzerdefiniert“ (mindestens 10 s) |
| Gültigkeit        | Die Auswahl gilt nur für die Sitzung. Der Standard des Dashboards steht in `json_metadata.refresh_frequency`.                                                             |
| Taktung           | `useAutoRefresh` mit einer `setTimeout`-Kette: der nächste Lauf startet erst, wenn alle Requests fertig sind                                                              |
| Unsichtbarer Tab  | pausiert; beim Sichtbarwerden sofort, falls überfällig                                                                                                                    |
| Requests          | `force: true`, umgeht also den [Ergebnis-Cache](ergebnis-cache.md)                                                                                                        |
| Ausnahmen         | Charts in `json_metadata.timed_refresh_immune_slices` werden übersprungen                                                                                                 |
| Bearbeitungsmodus | pausiert (ADR-018)                                                                                                                                                        |
| Anzeige           | dezent „Zuletzt aktualisiert: hh:mm:ss“, keine Toasts                                                                                                                     |
| Manuell           | „Jetzt aktualisieren“ lädt alle sichtbaren Charts mit `force: true` und startet den Timer neu                                                                             |

Eine eigene Liste `refreshIntervals` in `createQuasarDashboard(...)` **ersetzt** die Standardwerte
vollständig; nicht positive Werte werden verworfen
([keys.ts](../../packages/dashboard/src/keys.ts), `options.ts`).

Weil jeder Lauf `force: true` sendet, erzeugt ein kurzes Intervall bei vielen Charts echte Last auf
der Analyse-Datenbank. Löscht man einen Chart, entfernt das Backend ihn auch aus
`timed_refresh_immune_slices` ([Dashboard-Layout](dashboard-layout.md)).

## CSV-Export aus Dashboards

Das Item-Menü „CSV exportieren“ nutzt den **aktuellen** Abfragekontext des Charts, also mit den
angewendeten nativen Filtern. Exportiert wird die Abfrage `csvQueryIndex` des Plugins (bei Big Number
und Pivot die Detaildaten). Der Dateiname ist `<slugifizierter Chart-Name>_<YYYYMMDD-HHmmss>.csv` in
Ortszeit, der Client setzt ein UTF-8-BOM davor ([csv.ts](../../packages/dashboard/src/utils/csv.ts)).
Das Kapitel schreibt `<slug>`; gemeint ist der Chart-Name, nicht der Slug des Dashboards.

## Siehe auch

- [Native Filter](native-filter.md)
- [Dashboard-Layout](dashboard-layout.md)
- [Ergebnis-Cache](ergebnis-cache.md)
