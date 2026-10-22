# 1. Überblick

## 1.1 Was die Bibliothek leistet

- **Komplette REST-API des Frontends** unter einem konfigurierbaren Präfix (Standard `/api/v1`):
  Datenbanken, Datasets mit Spaltenwerten für Filter, Charts, Chart-Daten (JSON und CSV), Dashboards
  und native Filter. Antwortformen, Statuscodes und Fehlerkörper entsprechen dem Vertrag aus
  [Kapitel 11 des Entwicklerhandbuchs](../developer-guide/11-backend-anbindung.md).
- **Query-Engine:** übersetzt semantische Abfragen (`QueryObject`) in **parametrisiertes SQL**:
  Zeitfilter, Filter mit 17 Operatoren, Zeitraster von Sekunde bis Jahr, Gruppierung, gespeicherte
  und Ad-hoc-Metriken, Top-N-Serien, Sortierung, Paginierung, Rohdaten mit Gesamtzahl, SQL-Anzeige.
- **Metadaten-Speicher:** Tabellen `qd_*` in der Datenbank der Host-Anwendung, portabel zwischen
  PostgreSQL und H2. Das Schema wird beim Start angelegt oder per Flyway/Liquibase verwaltet.
- **Ergebnis-Cache** (LRU mit TTL), **CORS** für das Frontend, **Superset-ähnliche Fehler** mit
  `error_type`.
- **Auto-Konfiguration:** eine Abhängigkeit, keine Annotation. Jede Komponente ist eine Bean und
  lässt sich ersetzen.
- **Beispieldaten und Demo:** dieselben Datasets, Charts und Dashboards wie im Mock-Backend, als
  eigenes Modul und als lauffähige Anwendung.

## 1.2 Was sie bewusst nicht leistet

| Thema                                  | Warum nicht                                                        | Lösung in der Host-Anwendung                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Authentifizierung, Autorisierung       | Jede Organisation hat eigene Identitäten, Rollen und Token.        | Spring Security vor `/api/v1/**` ([Integrationsguide, Schritt 5](03-integrationsguide.md#schritt-5-absichern))  |
| Datasets über REST anlegen             | Wie in der Referenz: Datasets beschreiben freigegebene Tabellen.   | Registrierung im Code oder per Migration ([Schritt 4](03-integrationsguide.md#schritt-4-datasets-registrieren)) |
| Freies SQL (SQL Lab)                   | Der Client schickt nie SQL; nur so bleibt die API sicher.          | Gespeicherte Metriken kapseln SQL-Ausdrücke serverseitig.                                                       |
| Zeilen- oder Dataset-Berechtigungen    | Hängen am Fachmodell der Host-Anwendung.                           | Eigene Datenbankbenutzer je logischer Datenbank, Filter in Sichten (Views)                                      |
| Asynchrone Abfragen, Ergebnis-Speicher | Der Vertrag ist synchron.                                          | Zeitlimits in der Datenbank, Cache, Voraggregation                                                              |
| Rison, JSON-Strings statt Objekte      | Der Vertrag nutzt JSON-Objekte (Abweichung von Superset, gewollt). | Für echtes Superset gibt es den Proxy-Ansatz aus Kapitel 11.                                                    |

## 1.3 Module

| Modul                                  | Art        | Inhalt                                                                                              |
| -------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------- |
| `quasar-dashboard-backend`             | Bibliothek | Auto-Konfiguration, Controller, Services, Metadaten-Repositories, Query-Engine, Dialekte            |
| `quasar-dashboard-backend-sample-data` | Bibliothek | Beispieldaten des Mock-Backends: 4 Fakten-Tabellen (CSV, gzip), 4 Datasets, 10 Charts, 3 Dashboards |
| `quasar-dashboard-backend-demo`        | Anwendung  | Spring-Boot-Anwendung: Bibliothek + Beispieldaten auf H2 (Profil `postgres` für PostgreSQL)         |

Gruppe `de.jentsch.quasardashboard`, Version `0.1.0-SNAPSHOT`. Die beiden Bibliotheken werden mit
`maven-publish` veröffentlicht (Quellen-JAR inklusive), die Demo nicht.

## 1.4 Architektur

```mermaid
flowchart LR
  fe[Quasar-Frontend<br/>@jentsch/quasar-dashboard] -->|JSON über HTTP| sec[Spring Security<br/>der Host-Anwendung]
  sec --> ctrl[Controller<br/>web]
  ctrl --> svc[Services<br/>service]
  svc --> repo[Repositories<br/>metadata]
  repo --> store[MetadataStore]
  store --> mdb[(Metadaten-DB<br/>qd_*)]
  svc --> qc[QueryCompiler<br/>query]
  qc --> qe[QueryExecutor]
  svc --> cache[ResultCache]
  qe --> prov[AnalyticsDataSourceProvider]
  prov --> adb[(Analyse-DB<br/>Fakten-Tabellen)]
  qc -.-> dia[SqlDialect<br/>PostgreSQL, H2, eigene]
```

| Schicht       | Paket                           | Aufgabe                                                                         |
| ------------- | ------------------------------- | ------------------------------------------------------------------------------- |
| Web           | `web`                           | Routing, IDs und Body parsen, Antwort-Hüllen, Fehlerabbildung, CSV-Header       |
| Services      | `service`                       | Validierung, Fachlogik, Transaktionen, Verknüpfung Chart ↔ Dashboard            |
| Metadaten     | `metadata`, `list`, `dashboard` | SQL auf `qd_*`, Listenabfragen, Layout-Operationen auf `position_json`          |
| Query-Engine  | `query`, `time`, `sql`          | `QueryObject` parsen, prüfen, in SQL übersetzen, ausführen, Werte normalisieren |
| Konfiguration | `autoconfigure`, `datasource`   | Beans, Properties, Routing der Analyse-Datenquelle                              |
| Querschnitt   | `error`, `json`, `model`        | Fehlertypen, null-sichere JSON-Helfer, Ressourcen-Records                       |

Die Bibliothek hat **keine** eigene Persistenzschicht wie JPA. Alles ist schlankes JDBC über
`JdbcClient`, damit sie sich in jede Spring-Anwendung einfügt, ohne Entity-Scans oder einen
zweiten `EntityManager` mitzubringen.

## 1.5 Ein Request im Überblick

So beantwortet das Backend eine Chart-Abfrage:

```mermaid
sequenceDiagram
  participant FE as Frontend
  participant C as ChartController
  participant S as ChartDataService
  participant R as DatasetRepository
  participant Q as QueryCompiler
  participant K as ResultCache
  participant X as QueryExecutor
  participant DB as Analyse-DB
  FE->>C: POST /api/v1/chart/data (QueryContext)
  C->>S: run(body)
  S->>S: QueryContext prüfen (400)
  S->>R: find(datasource.id) (gecacht)
  loop je QueryObject
    S->>Q: compile(dataset, query, resultType, dialect, now)
    Q-->>S: CompiledQuery (SQL + Parameter) oder 422
    S->>K: get(key), außer bei force
    alt nicht im Cache
      S->>X: execute(compiled, dataSource)
      X->>DB: SELECT … (Parameter gebunden)
      DB-->>X: Zeilen
      X-->>S: QueryResult
      S->>K: put(key, result)
    end
  end
  S-->>C: JsonOutcome oder CsvOutcome
  C-->>FE: 200 {"result": [QueryResult, …]} oder text/csv
```

## 1.6 Datenhaltung

Die Bibliothek trennt **Metadaten** (was gibt es, wie sieht es aus) von **Analysedaten** (die
Zahlen). Beide können in derselben Datenbank liegen; in Produktion empfiehlt sich die Trennung
(siehe [Integrationsguide, Schritt 3](03-integrationsguide.md#schritt-3-analysedaten-anbinden)).

```mermaid
erDiagram
  qd_database ||--o{ qd_dataset : "enthält"
  qd_dataset ||--o{ qd_dataset_column : "hat Spalten"
  qd_dataset ||--o{ qd_dataset_metric : "hat Metriken"
  qd_dataset ||--o{ qd_chart : "Datenquelle von"
  qd_dashboard ||--o{ qd_dashboard_chart : "zeigt"
  qd_chart ||--o{ qd_dashboard_chart : "erscheint in"
  qd_database {
    BIGINT id PK
    VARCHAR database_name UK
    VARCHAR backend
  }
  qd_dataset {
    BIGINT id PK
    BIGINT database_id FK
    VARCHAR table_name
    VARCHAR schema_name
    VARCHAR main_dttm_col
  }
  qd_chart {
    BIGINT id PK
    VARCHAR slice_name
    VARCHAR viz_type
    BIGINT datasource_id FK
    TEXT params
    TEXT query_context
    BIGINT version
  }
  qd_dashboard {
    BIGINT id PK
    VARCHAR dashboard_title
    VARCHAR slug UK
    TEXT position_json
    TEXT json_metadata
    BIGINT version
  }
  qd_dashboard_chart {
    BIGINT dashboard_id FK
    BIGINT chart_id
  }
```

- JSON-Dokumente (`params`, `query_context`, `position_json`, `json_metadata`) liegen als `TEXT` in
  der Datenbank, damit das Schema auf PostgreSQL und H2 identisch ist. Die API liefert sie als
  JSON-Objekte aus.
- `qd_dashboard_chart` ist **abgeleitet**: Die Bibliothek schreibt sie bei jedem Speichern eines
  Dashboards aus den Chart-Kacheln von `position_json` neu. Die Tabelle beantwortet „In welchen
  Dashboards steckt Chart 7?“, ohne alle Layouts zu lesen.
- Zeitstempel (`changed_on`) werden als UTC-Wandzeit (`TIMESTAMP`) gespeichert und als ISO-8601 mit
  Millisekunden ausgeliefert (`2026-06-29T12:00:00.000Z`).
- `version` zählt jedes Schreiben eines Charts oder Dashboards mit und schützt vor dem Überschreiben
  fremder Änderungen ([5.2](05-rest-api.md#gleichzeitiges-bearbeiten-version)).

## 1.7 Verhältnis zum Mock-Backend

Das Mock-Backend (`packages/mock-backend`) ist die **ausführbare Spezifikation** des Vertrags. Das
Java-Backend wurde gegen sie entwickelt und wird gegen sie getestet: 86 exportierte Abfragen samt
erwarteter Ergebnisse laufen in jedem Build auf H2 und auf einem eingebetteten PostgreSQL 18
([Testen](09-testen.md#92-orakel-tests)).

Gewollte Unterschiede (ADR-026):

| Thema                 | Mock-Backend                      | Java-Backend                                                      |
| --------------------- | --------------------------------- | ----------------------------------------------------------------- |
| Auswertung            | In-Memory in TypeScript           | SQL in der Datenbank                                              |
| Gleiche Sortierwerte  | Reihenfolge des ersten Auftretens | Gruppierungsspalten aufsteigend als Tie-Breaker (deterministisch) |
| Gespeicherte Metriken | Kleine eigene Ausdruckssprache    | SQL-Ausdruck der Zieldatenbank, unverändert eingebettet           |
| Persistenz            | `localStorage` im Browser         | Tabellen `qd_*`                                                   |
| Datasets              | Seed-Daten                        | Registrierung durch die Host-Anwendung                            |
