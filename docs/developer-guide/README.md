# Entwicklerhandbuch `@jentsch/quasar-dashboard`

Dieses Handbuch richtet sich an Entwicklerinnen und Entwickler, die die Bibliothek in einer eigenen
Quasar-App einsetzen, an ein eigenes Backend anbinden oder erweitern möchten. Es beschreibt die
öffentliche API, die interne Architektur und die Konventionen des Codes.

> **Kurzfassung:** Die Bibliothek liefert Superset-ähnliche Bausteine für Quasar 2 – Dataset-Browser,
> Chart-Builder mit acht Visualisierungstypen, Dashboards mit Drag-&-Drop-Raster, native Filter,
> Auto-Refresh und CSV-Export. Sie ist reines Frontend und spricht eine Superset-ähnliche REST-API.
> Ein fertiges Backend dafür liegt als Spring-Boot-Bibliothek in `backend/`; es hat ein eigenes
> [Backend-Handbuch](../backend-handbuch/README.md).

## Lesepfade

| Ich möchte …                                  | Lies                                                                                                                                                                                              |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| die Bibliothek in meine App einbauen          | [Schnellstart](01-schnellstart.md) → [Konfiguration](03-konfiguration.md) → [Komponenten](04-komponenten/README.md)                                                                               |
| verstehen, wie der Code aufgebaut ist         | [Architektur](02-architektur.md) → [Quellcode-Karte](referenz/quellcode-karte.md)                                                                                                                 |
| mich als neues Teammitglied einarbeiten       | [Codeverständnis](16-codeverstaendnis.md) (Einarbeitungsplan in A.4)                                                                                                                              |
| mein eigenes Backend anbinden                 | [Backend-Anbindung](11-backend-anbindung.md) → [REST-Referenz](referenz/rest-api.md)                                                                                                              |
| das Spring-Boot-Backend einsetzen             | [Backend-Handbuch](../backend-handbuch/README.md) → [Integrationsguide](../backend-handbuch/03-integrationsguide.md)                                                                              |
| Dashboard in eine vorhandene App einbauen     | [Integration in eine bestehende Anwendung ohne Spring Boot](../integration-bestehende-anwendung.md) (Backend ohne Spring Boot, Frontend in Abschnitt 10)                                          |
| die Demo-App gegen ein echtes Backend starten | [Backend-Anbindung › Spring-Boot-Backend](11-backend-anbindung.md#spring-boot-backend) → [Dev-Proxy](../backend-handbuch/12-am-backend-entwickeln.md#125-frontend-und-backend-zusammen-dev-proxy) |
| am Spring-Boot-Backend mitarbeiten            | [Am Backend entwickeln](../backend-handbuch/12-am-backend-entwickeln.md) → [Architektur und Code](../backend-handbuch/07-architektur-und-code.md)                                                 |
| einen eigenen Chart-Typ bauen                 | [Visualisierungen](08-visualisierungen/README.md) → [Eigenen Typ erstellen](08-visualisierungen/eigenen-typ-erstellen.md)                                                                         |
| eigene Seiten mit Stores/Composables bauen    | [Composables](05-composables.md) → [Stores](06-stores.md) → [API-Client](07-api-client.md)                                                                                                        |
| die Bibliothek weiterentwickeln               | [Erweitern & Mitwirken](14-erweitern-und-mitwirken.md) → [Testing](13-testing.md)                                                                                                                 |
| ein Problem lösen                             | [Fehlerbehebung & FAQ](15-fehlerbehebung-faq.md)                                                                                                                                                  |

## Inhaltsverzeichnis

1. [Schnellstart](01-schnellstart.md) – Installation, Host-Setup, erste Seiten
2. [Architektur](02-architektur.md) – Schichten, Datenflüsse, Verzeichnisstruktur, Regeln
3. [Konfiguration](03-konfiguration.md) – Plugin-Optionen, Injection Keys, Auth-Muster
4. [Komponenten](04-komponenten/README.md)
   - [Datasets](04-komponenten/datasets.md) – `QdDatasetBrowser`, `QdDatasetPreview`
   - [Chart-Builder](04-komponenten/chart-builder.md) – `QdChartBuilder` und seine Controls
   - [Chart-Renderer & Chart-Liste](04-komponenten/chart-renderer-und-liste.md) – `QdChartRenderer`, `QdChartList`
   - [Dashboards](04-komponenten/dashboards.md) – `QdDashboardList`, `QdDashboard`, Raster, Editor
   - [Interne Bausteine](04-komponenten/interne-bausteine.md) – gemeinsame UI-Komponenten
5. [Composables](05-composables.md) – `useChartData`, `useAutoRefresh`, `useNativeFilters`, `useCsvExport`, `useDashboardApi`
6. [Stores](06-stores.md) – Pinia-Stores für Datasets, Charts, Dashboards, Builder und Dashboard-Ansicht
7. [API-Client](07-api-client.md) – HTTP-Client, Endpunkte, Fehlerbehandlung
8. [Visualisierungen](08-visualisierungen/README.md)
   - [Eingebaute Typen](08-visualisierungen/eingebaute-typen.md) – Parameter, Query-Bildung, Darstellung
   - [Control-Panel](08-visualisierungen/control-panel.md) – deklarative Controls, Validierung
   - [Eigenen Typ erstellen](08-visualisierungen/eigenen-typ-erstellen.md) – Schritt für Schritt
9. [Native Filter & Auto-Refresh](09-native-filter-und-refresh.md)
10. [Theming, Barrierefreiheit & i18n](10-theming-a11y-i18n.md)
11. [Backend-Anbindung](11-backend-anbindung.md) – REST-Vertrag und Semantik, Spring-Boot-Backend
12. [Mock-Backend](12-mock-backend.md) – MSW, Seed-Daten, Szenarien
13. [Testing](13-testing.md) – Unit-, Browser- und E2E-Tests
14. [Erweitern & Mitwirken](14-erweitern-und-mitwirken.md) – Konventionen und Rezepte
15. [Fehlerbehebung & FAQ](15-fehlerbehebung-faq.md)
16. [Codeverständnis](16-codeverstaendnis.md) – Abläufe im Detail, Code-Idiome, Invarianten, Debugging, Einarbeitungsplan

**Referenz**

- [Typen](referenz/typen.md) – alle öffentlichen TypeScript-Typen
- [REST-API](referenz/rest-api.md) – Endpunkte, Payloads, Statuscodes
- [i18n-Schlüssel](referenz/i18n-schluessel.md) – Aufbau des Namensraums `qd`
- [Quellcode-Karte](referenz/quellcode-karte.md) – jede Datei mit ihrer Aufgabe

## Begriffe

| Begriff                  | Bedeutung                                                                                                            |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| **Dataset**              | Abfragbare Tabelle/View mit Spalten- und Metrik-Metadaten (Superset: „SqlaTable“).                                   |
| **Metrik**               | Aggregat über eine Spalte. Gespeichert im Dataset (`metric_name`) oder ad hoc (`AdhocMetric`, z. B. `SUM(revenue)`). |
| **Chart**                | Gespeicherte Visualisierung: Viz-Typ + Parameter (`params`, Superset: `form_data`) + Dataset.                        |
| **Viz-Typ / Viz-Plugin** | Visualisierungsart (`table`, `bar`, …). Ein Plugin beschreibt Controls, Query-Bildung und Darstellung.               |
| **QueryContext**         | Request-Body von `POST /chart/data`: Datasource + eine oder mehrere `QueryObject`s.                                  |
| **Dashboard**            | Raster aus Chart- und Markdown-Items mit Layout (`position_json`) und Metadaten (`json_metadata`).                   |
| **Nativer Filter**       | Dashboard-weiter Filter (Werteliste, Zahlenbereich, Zeitraum, …), der auf Charts im Scope wirkt.                     |
| **ExtraFormData**        | Überschreibungen aus nativen Filtern, die an `buildQuery` eines Plugins übergeben werden.                            |

## Weitere Dokumente im Repository

- [`docs/backend-handbuch/`](../backend-handbuch/README.md) – Backend-Handbuch: Spring-Boot-Bibliothek,
  REST-API mit Beispielen, Integrationsguide, Entwicklung am Backend
- [`backend/README.md`](../../backend/README.md) – Kurzreferenz des Backends;
  [`backend/examples/reporting-service`](../../backend/examples/reporting-service/README.md) –
  Beispiel einer Host-Anwendung
- [`docs/benutzerhandbuch/`](../benutzerhandbuch/README.md) – Benutzerhandbuch der Demo-App (Bedienung ohne Code)
- [`README.md`](../../README.md) – Monorepo, Skripte, Teststrategie
- [`packages/dashboard/README.md`](../../packages/dashboard/README.md) – Kurzreferenz der Bibliothek
- [`docs/DECISIONS.md`](../DECISIONS.md) – Architekturentscheidungen (ADR)
- [`CHANGELOG.md`](../../CHANGELOG.md)
