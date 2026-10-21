---
typ: quelle
quellen:
  - docs/developer-guide/09-native-filter-und-refresh.md
aktualisiert: 2026-10-21
tags: [dashboard, filter, refresh]
---

# Quelle: Entwicklerhandbuch, Kapitel 9 „Native Filter und Auto-Refresh“

Native Filter (Typen, Datenmodell, Konfiguration, Anwenden, Wirkung auf Charts, Kaskaden,
URL-Zustand, eigene Seiten), Auto-Refresh und der CSV-Export aus Dashboards.

Datei:
[docs/developer-guide/09-native-filter-und-refresh.md](../../docs/developer-guide/09-native-filter-und-refresh.md)

## Kernaussagen

- Fünf Filtertypen: Auswahl, Bereich, Zeitbereich, Zeitraster, Zeitspalte.
- Filter werden gesammelt und erst mit „Filter anwenden“ übernommen; danach laden nur betroffene,
  sichtbare Charts neu.
- Ein Filter wirkt auf einen Chart nur im Scope, bei passendem Dataset (oder gleichnamiger bzw.
  zeitlicher Spalte) und mit Wert; Pflichtfilter ohne Wert blockieren den Chart.
- Kaskaden schränken die Werteliste eines Kindfilters über den Parameter `filters` ein.
- Auto-Refresh: sitzungsweise Auswahl, `setTimeout`-Kette, Pause bei verstecktem Tab und im
  Bearbeitungsmodus, `force: true`, Ausnahmen per `timed_refresh_immune_slices`.
- CSV-Export mit aktuellem Abfragekontext, Dateiname mit Zeitstempel, UTF-8-BOM.

## Abgleich mit dem Code

- **Stimmt:** Operatoren je Filtertyp, Regeln des Dataset-Abgleichs, Ablehnungsgründe,
  `missingRequired`, `ExtraFormData`, Standardintervalle (10 s bis 24 h), Minimum 10 s für eigene
  Intervalle, `setTimeout`-Kette und Pause bei verstecktem Tab, `timed_refresh_immune_slices`,
  Dateiname und BOM.
- **Präzisiert:** `<slug>` im Dateinamen ist der slugifizierte Chart-Name.
- **P-05:** Der Dialog bot jeden Auswahlfilter als Elternfilter an, auch aus einem anderen
  Dataset (behoben in `ba98cac`, Kapitel 9 beschreibt jetzt die Regel). `cascadeFilters()` schickt die Elternauswahl ohne `isExtra`; kennt das Dataset des
  Kindfilters die Spalte nicht, antwortet der Werte-Endpunkt mit 422 und die Liste bleibt leer. Per
  Probe gegen die Referenz-Engine belegt, siehe
  [Bekannte Probleme](../analysen/bekannte-probleme.md).

## Betroffene Wiki-Seiten

[Native Filter](../konzepte/native-filter.md) (neu geschrieben),
[Auto-Refresh](../konzepte/auto-refresh.md) (neu),
[Bekannte Probleme](../analysen/bekannte-probleme.md)
