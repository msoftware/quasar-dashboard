# Log

Chronologisches Protokoll aller Arbeiten am Wiki, neueste Einträge unten. Format der Überschrift:
`## [JJJJ-MM-TT] <aktion> | <titel>`. Letzte Einträge: `grep "^## \[" wiki/log.md | tail -5`.

## [2026-10-21] schema | Wiki angelegt

Schema in [CLAUDE.md](CLAUDE.md): drei Schichten (Repository als Rohquellen plus `raw/`, Wiki,
Schema), Seitentypen `quelle`/`entitaet`/`konzept`/`analyse`, YAML-Frontmatter für Dataview,
relative Markdown-Links, Abläufe für Einlesen, Fragen und Pflege.

## [2026-10-21] ingest | Erster Ingest: Gesamtbild

Eingelesen: `README.md`, `docs/DECISIONS.md`, `docs/developer-guide/02-architektur.md`,
`docs/backend-handbuch/01-ueberblick.md`, `docs/backend-handbuch/14-architekturentscheidungen.md`
(Überschriften und Entscheidungen), dazu Erkenntnisse aus der Arbeitssitzung vom selben Tag
(Dev-Proxy, überschriebenes JAR, Cache- und Slug-Fehler, Testausbau).

Angelegt: 5 Quellenseiten, 6 Entitäten, 12 Konzepte, 3 Analysen.

Befunde:

- **W-01:** ADR-021 nennt `vue-echarts` gebündelt, der Build hält es extern.
- **P-01:** `JsonMapper`-Ersatz der Backend-Auto-Konfiguration ist wirkungslos.

Vorschläge für die nächsten Ingests, nach Nutzen geordnet:

1. `docs/developer-guide/11-backend-anbindung.md` und `referenz/rest-api.md`: vervollständigen den
   [REST-Vertrag](konzepte/rest-vertrag.md).
2. `docs/backend-handbuch/06-query-engine.md` und `13-implementierungsdetails.md`: Tiefe für die
   [Query-Engine](konzepte/query-engine.md).
3. `docs/developer-guide/08-visualisierungen/` und `09-native-filter-und-refresh.md`: schließen die
   offenen Punkte bei [Viz-Plugins](konzepte/viz-plugins.md) und
   [Native Filter](konzepte/native-filter.md).
4. `CHANGELOG.md` und `docs/IMPLEMENTATION_REPORT.md`: Zeitachse und Stand der Umsetzung.
5. `docs/benutzerhandbuch/`: die Sicht der Anwender.

## [2026-10-21] lint | W-01 und P-01 erledigt

Beide Befunde des ersten Ingests sind behoben (Commit `409349c`): ADR-021 nennt `vue-echarts` jetzt
extern, und der `JsonMapper`-Ersatz der Backend-Auto-Konfiguration funktioniert. Aktualisiert:
[Widersprüche](analysen/widersprueche.md), [Bekannte Probleme](analysen/bekannte-probleme.md),
[Dashboard-Bibliothek](entitaeten/dashboard-bibliothek.md),
[Spring-Boot-Backend](entitaeten/spring-boot-backend.md), [Teststrategie](konzepte/teststrategie.md)
(501 Tests), [ADRs](quellen/decisions.md), [Übersicht](uebersicht.md), Index.

## [2026-10-21] ingest | Entwicklerhandbuch, Kapitel 11 „Backend-Anbindung“

Quelle: [Entwicklerhandbuch: Backend-Anbindung](quellen/entwicklerhandbuch-backend-anbindung.md).
Alle prüfbaren Aussagen am Code abgeglichen (Mock-Backend und Java-Backend).

Aktualisiert: [REST-Vertrag](konzepte/rest-vertrag.md) (Regeln, Pflichtverhalten der Endpunkte,
Fehlertabelle, Anbindungswege), [Query-Engine](konzepte/query-engine.md) (sieben
Verarbeitungsschritte, Operatoren, Metriken, Antwortformat, CSV),
[Zeitbereiche](konzepte/zeitbereiche.md) (alle Einheiten), [Orakel-Tests](konzepte/orakel-tests.md)
(`executeQuery` für eigene Backends), [Superset](entitaeten/superset.md) (Proxy-Übersetzungen),
[Entwicklungsumgebung](konzepte/entwicklungsumgebung.md), Index.

Befunde:

- **W-02 (neu):** Kapitel 11 beschreibt `errors[]` als allgemeines Fehlerformat und Feldfehler für
  400/422. Beide Backends liefern `errors` nur bei 422 und 500, Feldfehler bei 400 und 409.
- **Korrektur im Wiki:** Die Demo erlaubt als CORS-Origins `localhost:9000` **und**
  `127.0.0.1:9000`; die Seite Entwicklungsumgebung nannte nur `localhost`.
- **Lücke in der Quelle:** Quartale und Einheiten-Kürzel fehlen in der Zeitbereichstabelle.

Nächster Vorschlag: `docs/developer-guide/referenz/rest-api.md` (vervollständigt die Endpunkte)
oder `docs/backend-handbuch/06-query-engine.md` (SQL-Übersetzung im Detail).

## [2026-10-21] lint | W-02 erledigt

Kapitel 11 des Entwicklerhandbuchs beschreibt das Fehlerformat jetzt je Statuscode (Commit
`ca82515`). Aktualisiert: [Widersprüche](analysen/widersprueche.md),
[REST-Vertrag](konzepte/rest-vertrag.md),
[Quelle Kap. 11](quellen/entwicklerhandbuch-backend-anbindung.md), [Übersicht](uebersicht.md), Index.

## [2026-10-21] ingest | Entwicklerhandbuch, Referenz „REST-API“

Quelle: [Referenz REST-API](quellen/referenz-rest-api.md). Abgeglichen mit den Handlern des
Mock-Backends und den Repositories, Services und Controllern des Java-Backends.

Aktualisiert: [REST-Vertrag](konzepte/rest-vertrag.md) (Request- und Antworttypen je Endpunkt,
filter- und sortierbare Felder mit Standardsortierung, `limit` der Spaltenwerte), Index, Übersicht.

Befunde:

- **W-03 (neu):** Das Fehlerbeispiel der Referenz zeigt `errors[]` bei 404, derselbe Fehler wie W-02.
- **W-04 (neu):** Im Beispiel für `POST /chart/data` liegen `from_dttm`/`to_dttm` ein Jahr zu früh.
- **Lücke:** `id` als Filter- und Sortierfeld, die Filterfelder der Datenbanken, die sortierbaren
  Felder und das Standardlimit 1000 nennt die Referenz nicht; jetzt im Wiki.

Nächster Vorschlag: `docs/backend-handbuch/06-query-engine.md` (SQL-Übersetzung im Detail) oder
`docs/developer-guide/09-native-filter-und-refresh.md` (offene Punkte bei Native Filter).

## [2026-10-21] lint | W-03 und W-04 erledigt

Die REST-Referenz ist korrigiert (Commit `f1a214e`): Fehlerkörper je Status statt `errors[]` bei 404,
Zeitgrenzen des Beispiels passend zu „Last year“ am 2026-06-30. Aktualisiert:
[Widersprüche](analysen/widersprueche.md), [Quelle Referenz](quellen/referenz-rest-api.md),
[Übersicht](uebersicht.md), Index.

## [2026-10-21] ingest | Backend-Handbuch, Kapitel 6 „Query-Engine“

Quelle: [Backend-Handbuch: Query-Engine](quellen/backend-handbuch-query-engine.md). Abgeglichen mit
`QueryCompiler`, `QueryExecutor`, `ResultCache` und der Referenz-Engine
(`packages/mock-backend/src/engine/aggregate.ts`).

Aktualisiert: [Query-Engine](konzepte/query-engine.md) (neuer Abschnitt „SQL-Übersetzung im
Java-Backend“: Grundprinzip, Abfragearten, Filter-SQL, Zeitraster je Dialekt, Top-N, Sortierung,
Ergebniswerte, Sicherheit), [Zeitbereiche](konzepte/zeitbereiche.md) (aufgelöste Beispiele,
Kappung, ungültige Ausdrücke), [Ergebnis-Cache](konzepte/ergebnis-cache.md) (genauer Schlüssel),
Index, Übersicht.

Befunde:

- **P-04 (neu):** Bei gleichem Rang im Series-Limit behält Java den kleineren Serienwert, die
  Referenz vergleicht den JSON-Text (bei Zahlen `10` vor `9`, bei `"A"`/`"A B"` `"A B"`). Belegt mit
  einer temporären Vitest-Probe gegen `executeQuery`, die danach wieder entfernt wurde.
- Kleinigkeiten ohne eigenen Eintrag: H2-Formel für Minutenraster vereinfacht dargestellt;
  `TEMPORAL_RANGE` mit Nicht-String-Wert wirkt wie `No filter` (nicht dokumentiert).

Nächster Vorschlag: `docs/backend-handbuch/13-implementierungsdetails.md` oder
`docs/developer-guide/09-native-filter-und-refresh.md`.

## [2026-10-21] lint | P-04 erledigt

Die Referenz-Engine löst Gleichstände im Series-Limit jetzt wie das Java-Backend auf (Commit
`ca4446d`): Werte statt JSON-Text, `NULL` zuletzt. Neuer Orakel-Fall, damit 86 Fälle je Datenbank
und 503 Backend-Tests. Aktualisiert: [Bekannte Probleme](analysen/bekannte-probleme.md),
[Orakel-Tests](konzepte/orakel-tests.md), [Query-Engine](konzepte/query-engine.md),
[Teststrategie](konzepte/teststrategie.md), [Spring-Boot-Backend](entitaeten/spring-boot-backend.md),
[Mock-Backend](entitaeten/mock-backend.md), Quellenseiten, [Übersicht](uebersicht.md), Index.

## [2026-10-21] ingest | Backend-Handbuch, Kapitel 13 „Implementierungsdetails“

Quelle: [Backend-Handbuch: Implementierungsdetails](quellen/backend-handbuch-implementierungsdetails.md).
Abgeglichen mit Auto-Konfiguration, Controllern, `ApiExceptionHandler`, Dialekten, `QueryResult`,
`DatasetService` und `schema.sql`.

Neu: [Metadaten-Speicher](konzepte/metadaten-speicher.md) (Schema, `MetadataStore`, Repositories,
Zustand pro Instanz). Aktualisiert: [Spring-Boot-Backend](entitaeten/spring-boot-backend.md)
(Verdrahtung, HTTP-Schicht), [Query-Engine](konzepte/query-engine.md) (zwei Validierungsstufen,
Innenleben des Compilers), [REST-Vertrag](konzepte/rest-vertrag.md) (Robustheit: `Content-Type`,
404 bei ungültigen IDs, Schrägstrich), [Ergebnis-Cache](konzepte/ergebnis-cache.md) (Umsetzung),
[Dashboard-Layout](konzepte/dashboard-layout.md) (Speicherung),
[Determinismus](konzepte/determinismus.md) (`changed_on` mit `fixed-now`), Index, Übersicht.

Befund:

- **W-05 (neu):** 13.1 beschreibt den `JsonMapper`-Ersatz wie vor Commit `409349c`; 13.2 nennt
  `errors` in der Tabelle der Antwort-Hüllen für alle Fehler.

Nächster Vorschlag: `docs/developer-guide/09-native-filter-und-refresh.md` (offene Punkte bei Native
Filter) oder `docs/developer-guide/08-visualisierungen/` (Viz-Plugins).

## [2026-10-21] lint | W-05 erledigt

Kapitel 13 des Backend-Handbuchs ist korrigiert (Commit `971b64f`): 13.1 beschreibt den
`JsonMapper`-Ersatz mit zwei bedingten Bean-Methoden, 13.2 nennt `errors` nur für 422 und 500. Kein
anderes Kapitel beschreibt den alten `ObjectProvider`-Weg. Aktualisiert:
[Widersprüche](analysen/widersprueche.md),
[Quelle Kap. 13](quellen/backend-handbuch-implementierungsdetails.md), [Übersicht](uebersicht.md),
Index.

## [2026-10-21] ingest | Entwicklerhandbuch, Kapitel 9 „Native Filter und Auto-Refresh“

Quelle: [Entwicklerhandbuch: Native Filter und Refresh](quellen/entwicklerhandbuch-native-filter-und-refresh.md).
Abgeglichen mit `utils/native-filters.ts`, `FilterConfigDialog.vue`, `NativeFilterControl.vue`,
`useAutoRefresh.ts`, `keys.ts`, `refresh.ts`, `stores/dashboard-view.ts` und `utils/csv.ts`.

Neu geschrieben: [Native Filter](konzepte/native-filter.md) (Filtertypen, Konfiguration, Anwenden,
Regeln je Chart, `ExtraFormData`, Kaskaden, URL); damit ist der offene Punkt der Seite erledigt. Neu:
[Auto-Refresh](konzepte/auto-refresh.md) (Intervalle, Taktung, Ausnahmen, CSV-Export). Aktualisiert:
[Dashboard-Layout](konzepte/dashboard-layout.md), Index, Übersicht.

Befunde:

- **P-05 (neu):** Kaskaden über Datasets hinweg liefern eine stumm leere Werteliste, weil
  `cascadeFilters()` `isExtra` entfernt und der Dialog Elternfilter jedes Datasets anbietet. Belegt
  mit einer temporären Probe gegen die Referenz-Engine, die danach wieder entfernt wurde.
- **Präzisierung:** `<slug>` im CSV-Dateinamen ist der slugifizierte Chart-Name.

Nächster Vorschlag: `docs/developer-guide/08-visualisierungen/` (offener Punkt bei Viz-Plugins) oder
`docs/developer-guide/06-stores.md`.

## [2026-10-21] lint | P-05 erledigt

Kaskaden über Datasets hinweg sind behoben (Commit `ba98cac`, nur Frontend): `canCascadeFrom()`
begrenzt die angebotenen Elternfilter, der Dialog entfernt unbrauchbare beim Speichern, und
`cascadeFilters()` überspringt sie in älteren Konfigurationen. Aktualisiert:
[Bekannte Probleme](analysen/bekannte-probleme.md), [Native Filter](konzepte/native-filter.md),
[Quelle Kap. 9](quellen/entwicklerhandbuch-native-filter-und-refresh.md), [Übersicht](uebersicht.md),
Index.

## [2026-10-21] ingest | Entwicklerhandbuch, Kapitel 8 „Visualisierungen“

Quelle: [Entwicklerhandbuch: Visualisierungen](quellen/entwicklerhandbuch-visualisierungen.md)
(vier Dateien). Abgeglichen mit `types/viz.ts`, `viz/registry.ts`, `viz/echarts.ts`, `keys.ts`,
`utils/colors.ts`, `utils/grid.ts`, `viz/shared/chart-options.ts`, `TableChart.vue`, `PieChart.vue`
und den genannten Testdateien.

Neu geschrieben: [Viz-Plugins](konzepte/viz-plugins.md) (Schnittstelle, Lebenszyklus, Typ- und
Dataset-Wechsel, Registry, die acht Typen, Zahlenformate, Regeln für Autoren, Wege A und B); damit
ist der offene Punkt der Seite erledigt. Aktualisiert: Index, Übersicht.

Befunde:

- **W-06 (neu):** „Eigenen Typ erstellen“ nennt für eingebaute Typen `VizType` statt
  `BuiltinVizType` und die Namensregel ohne die Grenze von 64 Zeichen.
- Hinweis ohne Eintrag: die Unit-Test-Vorlage nutzt `fixtureResult`, das es so nicht gibt.

Nächster Vorschlag: `docs/developer-guide/06-stores.md` oder das Benutzerhandbuch.

## [2026-10-21] lint | W-06 erledigt

„Eigenen Typ erstellen“ ist korrigiert (Commit `fec7d55`): `BuiltinVizType` statt `VizType` in Weg B,
Namensregel mit `{0,63}`. Keine andere Stelle der Doku nennt das alte Muster. Aktualisiert:
[Widersprüche](analysen/widersprueche.md), [Viz-Plugins](konzepte/viz-plugins.md),
[Quelle Kap. 8](quellen/entwicklerhandbuch-visualisierungen.md), [Übersicht](uebersicht.md), Index.

## [2026-10-22] query | Code-Review und Umsetzung der neun Maßnahmen

Anlass: Code-Review des ganzen Repositorys (Gespräch, 2026-10-22), danach Umsetzung aller Maßnahmen
in den Commits `75cc3dd`, `967a628`, `543332a`, `2eb8a69`, `bce9bac` und `55f9a60` (ADR-027,
BE-23 … BE-25). Neu: [Code-Review 2026-10](analysen/code-review-2026-10.md).

Aktualisiert: [REST-Vertrag](konzepte/rest-vertrag.md) (`version`, 409, 504, Grenzen,
Datenbankfehler mit Referenz), [Query-Engine](konzepte/query-engine.md) (`row_limit` ohne Angabe =
Maximum, Abfragen je Request, Sicherheit), [Ergebnis-Cache](konzepte/ergebnis-cache.md) (Zeilengrenze),
[Metadaten-Speicher](konzepte/metadaten-speicher.md) (Spalte `version`, Schema-Upgrade),
[Reporting-Service](entitaeten/reporting-service.md) (Rechtefilter), [Teststrategie](konzepte/teststrategie.md)
(CI, Testzahlen), [Quelle ADRs](quellen/decisions.md), [Quelle Kap. 14](quellen/backend-architekturentscheidungen.md),
[Übersicht](uebersicht.md), Index.

Keine neuen Widersprüche: Die Handbücher wurden im selben Zug angepasst. Die Quellseiten zu Kapitel 6,
11, 13 und zur REST-Referenz beschreiben den Stand vor dem Review; ihre Aussagen zu `row_limit` und
Fehlermeldungen gelten nur noch eingeschränkt. Vorschlag: diese Kapitel bei Gelegenheit neu einlesen.

## [2026-10-22] query | Zweites Review: Chart-Builder, Dashboard-Ansicht, Viz-Plugins

Anlass: eigener Review-Durchgang über `QdChartBuilder`, `stores/dashboard-view.ts` und die
Viz-Plugins, danach Umsetzung aller neun Maßnahmen (Commits `263f379`, `03b7593`). Ergänzt:
[Code-Review 2026-10](analysen/code-review-2026-10.md) (Abschnitt „Zweites Review“).

Aktualisiert: [Viz-Plugins](konzepte/viz-plugins.md) (Big Number, Torte, Heatmap, Regel „Rohwert als
Schlüssel“), [Teststrategie](konzepte/teststrategie.md) (Testzahlen), Index.

Keine neuen Widersprüche; die Handbücher wurden im selben Zug angepasst. Die Quellseite zu Kapitel 8
(`quellen/entwicklerhandbuch-visualisierungen.md`) beschreibt Big Number und Torte noch im alten
Stand. Vorschlag: Kapitel 8 bei Gelegenheit neu einlesen.

## [2026-10-25] lint | Abgleich nach den manuellen Testläufen

Anlass: zwei vollständige Durchläufe des manuellen Testplans und ihre Korrekturen (Commits
`4c061f5` bis `e3fe9eb`). Neu: [Manueller Testlauf 2026-10](analysen/manueller-testlauf-2026-10.md).

Aktualisiert: [Native Filter](konzepte/native-filter.md) (Bedingung 4, Grund `no_time_axis`),
[Dashboard-Layout](konzepte/dashboard-layout.md) (Kompaktierung ohne Undo-Schritt und ohne
Änderung), [Teststrategie](konzepte/teststrategie.md) (manuelle Ebene, Testzahlen),
[Demo-App](entitaeten/demo-app.md) (Dunkelmodus, Boot-Reihenfolge), Index.

In den Handbüchern im selben Zug korrigiert: erledigte Einträge in FAQ, Anleitung und Teil F des
Entwicklerhandbuchs, Anzahl der Tests der Beispielanwendung (16 statt 13), Boot-Reihenfolge der Demo.
Keine neuen Widersprüche. Die Quellseite zu Kapitel 9
(`quellen/entwicklerhandbuch-native-filter-und-refresh.md`) fasst die Gründe für `rejected` nicht
einzeln zusammen und bleibt gültig.

## [2026-10-25] lint | Teil F: Zeitbereichs-Dialog und „Titel anzeigen“ erledigt

Die beiden letzten offenen Punkte aus Teil F des Entwicklerhandbuchs sind behoben: Der
Zeitbereichs-Dialog positioniert sich nach einem Moduswechsel neu und scrollt nur seinen Inhalt;
`show_title` wirkt im `QdChartRenderer` (Prop `showTitle` folgt standardmäßig der Option) und in der
Kopfzeile der Dashboard-Kachel. Handbücher, Testplan (D-149) und Screenshots angepasst, FAQ-Einträge
entfernt. Aktualisiert: [Teststrategie](konzepte/teststrategie.md) (Testzahlen).

## [2026-11-15] ingest | Integrationsanleitung ohne Spring Boot und Beispiel `plain-spring-host`

Eingelesen: `docs/integration-bestehende-anwendung.md` (Commits `7844d40`, `1eb6078` und der Stand
im Arbeitsverzeichnis), die README und der Code von `backend/examples/plain-spring-host` (Backend
aus Commit `47b6c3e`; Session-Login, Frontend und Browser-Tests am 2026-11-15 noch nicht
committet), dazu `ci.yml`, `e2e.yml`, `pnpm-workspace.yaml` und `eslint.config.js`.

Neu: [Quelle Integrationsanleitung](quellen/integrationsanleitung-ohne-spring-boot.md),
[Quelle README des Beispiels](quellen/plain-spring-host-readme.md),
[plain-spring-host](entitaeten/plain-spring-host.md),
[Einbettung ohne Spring Boot](konzepte/einbettung-ohne-spring-boot.md).

Aktualisiert: [Spring-Boot-Backend](entitaeten/spring-boot-backend.md) (Abschnitt „Ohne Spring
Boot“, zweites Beispiel), [Reporting-Service](entitaeten/reporting-service.md),
[Dashboard-Bibliothek](entitaeten/dashboard-bibliothek.md) (Einbau in eine vorhandene App),
[Demo-App](entitaeten/demo-app.md), [Teststrategie](konzepte/teststrategie.md) (Beispiel-Hosts,
Job `host-e2e`), [Entwicklungsumgebung](konzepte/entwicklungsumgebung.md) (Ports 9100 und 18090,
Proxy mit Session-Cookie, Stolperfallen), [Ergebnis-Cache](konzepte/ergebnis-cache.md) (Folgen für
Hosts), [Metadaten-Speicher](konzepte/metadaten-speicher.md) (Liquibase),
[Abhängigkeitsregeln](konzepte/abhaengigkeitsregeln.md) (Frontends der Beispiele im Workspace),
[REST-Vertrag](konzepte/rest-vertrag.md) (Cookie über `fetch`), [Quelle README](quellen/readme.md),
[Übersicht](uebersicht.md), Index.

Neue Einträge in [Bekannte Probleme](analysen/bekannte-probleme.md): P-06 (Liquibase auf
wiederverwendeter H2-Datenbank mit `DATABASE_TO_LOWER`), P-07 (Zeitlimit gilt nicht für
Wertelisten), P-08 (Listen ohne Leser-Modus). Neue Einträge in
[Widersprüche](analysen/widersprueche.md): W-07 (README nennt 433 statt 443 Fälle des manuellen
Testplans), W-08 (README-Zeile zu `pnpm test` unvollständig). Die Quellen sind nicht korrigiert.

Am Code nachgeprüft: Testzahlen (55, 25, 35), Ports, `credentials: 'omit'`, die CSRF-Regel in
`AppLogin`, die Eigenschaften der Listen, der Weg der Wertelisten am `QueryExecutor` vorbei.

Offen: Der CI-Job `host-e2e` ist noch nie gelaufen. Vorschläge für die nächsten Ingests: die README
des Reporting-Service, Kapitel 3 des Backend-Handbuchs (Integrationsguide, auf den die Anleitung
oft verweist) und Kapitel 3 des Entwicklerhandbuchs (Konfiguration, Option `fetch`).

## [2026-11-15] lint | Offene Punkte P-06 bis P-08, W-07 und W-08 erledigt

Auf Wunsch des Menschen behoben und in den Quellen nachgezogen (Stand im Arbeitsverzeichnis, noch
nicht committet):

- **P-07:** `query.timeout` gilt jetzt auch für die Wertelisten der Filter. `QueryExecutor.client()`,
  neues Konstruktor-Argument an `DatasetService`, zwei Tests in `QueryLimitsApiTest`.
- **P-08:** Eigenschaft `readonly` an `QdDashboardList` und `QdChartList`, vier Browser-Tests.
- **P-06:** Ursache geklärt (Liquibase setzt für H2 groß gespeicherte Namen voraus) und im Beispiel
  mit `LowerCaseH2Database` behoben, neuer `RestartOnH2Test`.
- **W-07, W-08:** README korrigiert (443 Fälle, Zeile zu `pnpm test`).

Aktualisiert: [Bekannte Probleme](analysen/bekannte-probleme.md) und
[Widersprüche](analysen/widersprueche.md) (alle fünf Einträge nach „Erledigt“),
[plain-spring-host](entitaeten/plain-spring-host.md), [Spring-Boot-Backend](entitaeten/spring-boot-backend.md),
[Dashboard-Bibliothek](entitaeten/dashboard-bibliothek.md),
[Einbettung ohne Spring Boot](konzepte/einbettung-ohne-spring-boot.md),
[Teststrategie](konzepte/teststrategie.md) (530 Backend-Tests, 58 im Beispiel, 88 Browser-Tests),
[Entwicklungsumgebung](konzepte/entwicklungsumgebung.md), [Metadaten-Speicher](konzepte/metadaten-speicher.md),
[Abhängigkeitsregeln](konzepte/abhaengigkeitsregeln.md), die Quellseiten zur Anleitung, zur README des
Beispiels und zur README, [Übersicht](uebersicht.md), Index.

Daten präzisiert: Wo der vorige Eintrag nur „November 2026“ nennen konnte, stehen jetzt die Tage
aus dem Gesprächsprotokoll (Anleitung und Backend des Beispiels 2026-11-14, Frontend und die Funde
2026-11-15).

Lehre: Die Gegenprobe zu P-07 zeigte, dass ein Test über HTTP das Zeitlimit auf H2 nicht belegt,
weil es dort an der Verbindung hängen bleibt. Belegt ist die Korrektur durch einen Test, der die
Anweisungen selbst prüft.

Weiter offen: Der CI-Job `host-e2e` ist noch nie auf GitHub gelaufen.
