---
typ: quelle
quellen:
  - docs/developer-guide/02-architektur.md
aktualisiert: 2026-10-21
tags: [frontend, architektur]
---

# Quelle: Entwicklerhandbuch, Kapitel 2 „Architektur“

Architektur der Frontend-Bibliothek: Monorepo, Schichten, Plugin-Installation, Datenflüsse im
Chart-Builder und im Dashboard, Darstellungs-Pipeline, Grundprinzipien, öffentliche API und Build.

Datei: [docs/developer-guide/02-architektur.md](../../docs/developer-guide/02-architektur.md)

## Kernaussagen

- Schichten der Bibliothek: Typen → API-Client → Utils → Viz-Plugins → Pinia-Stores → Composables →
  Komponenten. `buildQuery` und `transformProps` sind reine Funktionen.
- `createQuasarDashboard()` stellt API-Client, Optionen und Testmodus per `provide` bereit, mischt
  die i18n-Texte in die i18n-Instanz der App und registriert ECharts und die eingebauten Viz-Typen.
- Chart-Builder: Daten-Controls machen die Vorschau „veraltet“ (`stale`), Anpassen-Controls rechnen
  sofort neu, ein neuer Request bricht den alten ab.
- Dashboard: jede Ansicht hat einen eigenen Store (`qd-dashboard-view-<id|slug>`), Charts laden erst
  bei Sichtbarkeit, höchstens sechs Anfragen parallel, native Filter werden je Chart zu
  `ExtraFormData` verrechnet.
- Grundprinzipien: router-unabhängig, Host-Instanzen von Pinia und i18n nutzen, Superset-ähnlicher
  Vertrag, Abbrechen statt Ignorieren, Lazy Loading, Fremdbibliotheken gekapselt, keine
  hartcodierten Texte, `data-testid` überall.
- Öffentlich ist nur, was `src/index.ts` exportiert.
- Build: Bibliotheksmodus mit drei Einstiegen, Peers extern, `vue-echarts` ebenfalls extern,
  `size-check` ≤ 250 kB gzip (aktuell etwa 161 kB).

## Betroffene Wiki-Seiten

[Dashboard-Bibliothek](../entitaeten/dashboard-bibliothek.md),
[Viz-Plugins](../konzepte/viz-plugins.md), [Native Filter](../konzepte/native-filter.md),
[Abhängigkeitsregeln](../konzepte/abhaengigkeitsregeln.md),
[Widersprüche](../analysen/widersprueche.md)
