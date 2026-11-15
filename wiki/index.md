# Index des Projekt-Wikis

Katalog aller Seiten, gruppiert nach Typ. Einstieg: [Übersicht](uebersicht.md). Regeln für die
Pflege: [CLAUDE.md](CLAUDE.md). Verlauf: [Log](log.md). Externe Quellen ablegen:
[raw/](raw/README.md).

## Analysen

| Seite                                                                | Zusammenfassung                                                                                                                |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| [Übersicht](uebersicht.md)                                           | Das Projekt in einem Bild: Teile, tragende Ideen, offene Punkte                                                                |
| [Widersprüche](analysen/widersprueche.md)                            | Wo Quellen sich oder dem Code widersprechen (0 offen, 8 erledigt)                                                              |
| [Bekannte Probleme](analysen/bekannte-probleme.md)                   | Gefundene Fehler und Schwächen mit Stand: 0 offen, 8 erledigt                                                                  |
| [Code-Review 2026-10](analysen/code-review-2026-10.md)               | Zwei Reviews mit je neun Befunden (Grenzen, Rechte, Sperren, CSV, CI; still falsche Chart-Werte, Wettläufe) und ihre Umsetzung |
| [Manueller Testlauf 2026-10](analysen/manueller-testlauf-2026-10.md) | Zwei Durchläufe des Testplans (443 Fälle): Ergebnisse, Fehler, Behebungen, Entscheidungen                                      |

## Entitäten

| Seite                                                      | Zusammenfassung                                                 |
| ---------------------------------------------------------- | --------------------------------------------------------------- |
| [Dashboard-Bibliothek](entitaeten/dashboard-bibliothek.md) | `@jentsch/quasar-dashboard`: Schichten, öffentliche API, Build  |
| [Mock-Backend](entitaeten/mock-backend.md)                 | `@jentsch/mock-backend`: ausführbare Spezifikation, MSW, Orakel |
| [Demo-App](entitaeten/demo-app.md)                         | Quasar-App als Host, Routen, Mock-/Proxy-/Direkt-Modus          |
| [Spring-Boot-Backend](entitaeten/spring-boot-backend.md)   | Java-Bibliothek: Module, Verdrahtung, HTTP-Schicht, Qualität    |
| [Reporting-Service](entitaeten/reporting-service.md)       | Beispiel-Host-App als eigener Build (Composite Build)           |
| [plain-spring-host](entitaeten/plain-spring-host.md)       | Beispiel-Host ohne Spring Boot mit Quasar-Frontend und Tests    |
| [Superset](entitaeten/superset.md)                         | Vorbild: was übernommen wurde, was bewusst anders ist           |

## Konzepte

| Seite                                                                  | Zusammenfassung                                                                                         |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [REST-Vertrag](konzepte/rest-vertrag.md)                               | Regeln, Endpunkte mit Typen, Pflichtverhalten, filter-/sortierbare Felder, Fehlerformen                 |
| [Query-Engine](konzepte/query-engine.md)                               | Verarbeitungsschritte, Antwortformat, SQL-Übersetzung im Java-Backend, Unterschiede zur Referenz        |
| [Zeitbereiche](konzepte/zeitbereiche.md)                               | Grammatik, Anker, aufgelöste Beispiele, eine Grammatik an drei Orten                                    |
| [Determinismus](konzepte/determinismus.md)                             | festes „jetzt“, Seed, UTC, Testmodus; Cache auf der Systemuhr                                           |
| [Orakel-Tests](konzepte/orakel-tests.md)                               | 86 exportierte Fälle sichern Gleichheit der Backends                                                    |
| [Dashboard-Layout](konzepte/dashboard-layout.md)                       | `position_json`, `json_metadata`, Verknüpfung Chart ↔ Dashboard                                         |
| [Native Filter](konzepte/native-filter.md)                             | Filtertypen, Konfiguration, Anwenden, Wirkung auf Charts, Kaskaden, URL                                 |
| [Auto-Refresh](konzepte/auto-refresh.md)                               | Intervalle, Taktung, Ausnahmen, CSV-Export aus Dashboards                                               |
| [Viz-Plugins](konzepte/viz-plugins.md)                                 | Schnittstelle, Lebenszyklus, Registry, die acht Typen, Zahlenformate, eigene Typen                      |
| [Ergebnis-Cache](konzepte/ergebnis-cache.md)                           | LRU mit TTL im Java-Backend, Simulation im Mock-Backend                                                 |
| [Metadaten-Speicher](konzepte/metadaten-speicher.md)                   | Tabellen `qd_*`, `MetadataStore`, Repositories, Zustand pro Instanz                                     |
| [Entwicklungsumgebung](konzepte/entwicklungsumgebung.md)               | Ports, Dev-Proxy, CORS, Stolperfallen wie das überschriebene JAR                                        |
| [Abhängigkeitsregeln](konzepte/abhaengigkeitsregeln.md)                | wer wen importieren darf und warum                                                                      |
| [Teststrategie](konzepte/teststrategie.md)                             | Unit, Komponenten, E2E, Backend, Beispiel-Hosts, CI; bemerkenswerte Entscheidungen                      |
| [Einbettung ohne Spring Boot](konzepte/einbettung-ohne-spring-boot.md) | Zwei Kontexte, Reporting-Datenbank, Rechte per Interceptor, Anmeldung über `fetch`, Vergleich der Hosts |

## Quellen

| Seite                                                                                                    | Rohquelle                                                               |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [README](quellen/readme.md)                                                                              | `README.md`                                                             |
| [Integrationsanleitung ohne Spring Boot](quellen/integrationsanleitung-ohne-spring-boot.md)              | `docs/integration-bestehende-anwendung.md`                              |
| [README von plain-spring-host](quellen/plain-spring-host-readme.md)                                      | `backend/examples/plain-spring-host/README.md`                          |
| [ADRs](quellen/decisions.md)                                                                             | `docs/DECISIONS.md` (ADR-001 … ADR-027)                                 |
| [Entwicklerhandbuch: Architektur](quellen/entwicklerhandbuch-architektur.md)                             | `docs/developer-guide/02-architektur.md`                                |
| [Entwicklerhandbuch: Visualisierungen](quellen/entwicklerhandbuch-visualisierungen.md)                   | `docs/developer-guide/08-visualisierungen/` (4 Dateien)                 |
| [Entwicklerhandbuch: Backend-Anbindung](quellen/entwicklerhandbuch-backend-anbindung.md)                 | `docs/developer-guide/11-backend-anbindung.md`                          |
| [Entwicklerhandbuch: Native Filter und Refresh](quellen/entwicklerhandbuch-native-filter-und-refresh.md) | `docs/developer-guide/09-native-filter-und-refresh.md`                  |
| [Referenz REST-API](quellen/referenz-rest-api.md)                                                        | `docs/developer-guide/referenz/rest-api.md`                             |
| [Backend-Handbuch: Überblick](quellen/backend-handbuch-ueberblick.md)                                    | `docs/backend-handbuch/01-ueberblick.md`                                |
| [Backend-Handbuch: Query-Engine](quellen/backend-handbuch-query-engine.md)                               | `docs/backend-handbuch/06-query-engine.md`                              |
| [Backend-Handbuch: Implementierungsdetails](quellen/backend-handbuch-implementierungsdetails.md)         | `docs/backend-handbuch/13-implementierungsdetails.md`                   |
| [Backend-Handbuch: Architekturentscheidungen](quellen/backend-architekturentscheidungen.md)              | `docs/backend-handbuch/14-architekturentscheidungen.md` (BE-01 … BE-25) |
