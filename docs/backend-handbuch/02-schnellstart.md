# 2. Schnellstart

In fünf Minuten läuft der Demo-Server mit den Beispieldaten, beantwortet erste Requests und
versorgt die Demo-App des Frontends.

**Voraussetzungen:** ein installiertes JDK 21 (Gradle lädt keins herunter) und für das Frontend
Node ≥ 22 mit pnpm. Gradle selbst musst du nicht installieren, der Wrapper
`backend/gradlew` lädt Version 9.8.

## 2.1 Demo-Server starten

```bash
cd backend
./gradlew :quasar-dashboard-backend-demo:bootRun
```

Der Server lauscht auf `http://localhost:8080`, die API liegt unter `/api/v1`. Beim Start legt er in
einer H2-In-Memory-Datenbank die Metadaten-Tabellen an, lädt vier Fakten-Tabellen (`public.sales`,
`public.web_traffic`, `hr.employees`, `main.inventory`) und registriert Datasets, Charts und
Dashboards. „Jetzt“ ist auf `2026-06-30T00:00:00Z` fixiert, das Ende der Beispieldaten.

Alternativ als ausführbares JAR:

```bash
./gradlew :quasar-dashboard-backend-demo:bootJar
java -jar quasar-dashboard-backend-demo/build/libs/quasar-dashboard-backend-demo-0.1.0-SNAPSHOT.jar --server.port=8081
```

## 2.2 Erste Requests

Alle Ausgaben stammen vom laufenden Demo-Server, lange Antworten sind mit `…` gekürzt.

**Datenbanken auflisten:**

```bash
curl http://localhost:8080/api/v1/database/
```

```json
{
  "count": 2,
  "ids": [1, 2],
  "result": [
    { "id": 1, "database_name": "analytics", "backend": "postgresql" },
    { "id": 2, "database_name": "warehouse", "backend": "duckdb" }
  ]
}
```

**Umsatz je Region im letzten Quartal**, nur Online- und Partner-Verkäufe, die drei stärksten
Regionen:

```bash
curl -X POST http://localhost:8080/api/v1/chart/data \
  -H 'Content-Type: application/json' \
  -d '{
    "datasource": {"id": 1, "type": "table"},
    "queries": [{
      "columns": ["region"],
      "metrics": ["total_revenue",
                  {"expressionType": "SIMPLE", "aggregate": "COUNT_DISTINCT",
                   "column": {"column_name": "country"}, "label": "countries"}],
      "filters": [{"col": "channel", "op": "IN", "val": ["Online", "Partner"]}],
      "time_range": "Last quarter",
      "orderby": [["total_revenue", false]],
      "row_limit": 3
    }],
    "result_format": "json",
    "result_type": "full"
  }'
```

```json
{
  "result": [
    {
      "colnames": ["region", "total_revenue", "countries"],
      "coltypes": [1, 0, 0],
      "rowcount": 3,
      "data": [
        { "region": "AMER", "total_revenue": 171883.11, "countries": 2 },
        { "region": "EMEA", "total_revenue": 144854.93, "countries": 5 },
        { "region": "APAC", "total_revenue": 110873.63, "countries": 4 }
      ],
      "applied_filters": [{ "column": "order_date" }, { "column": "channel" }],
      "rejected_filters": [],
      "from_dttm": 1774828800000,
      "to_dttm": 1782777600000,
      "query": "SELECT \"region\" AS qd_c0, (SUM(revenue)) AS qd_m0, COUNT(DISTINCT \"country\") AS qd_m1 FROM \"public\".\"sales\" WHERE (\"order_date\" >= '2026-03-30 00:00:00' AND \"order_date\" < '2026-06-30 00:00:00') AND (\"channel\" IN ('Online', 'Partner')) GROUP BY \"region\" ORDER BY 2 DESC NULLS LAST, 1 ASC NULLS LAST LIMIT 3",
      "is_cached": false,
      "queried_dttm": "2026-06-30T00:00:00.000Z"
    }
  ]
}
```

Was hier passiert ist:

- `total_revenue` ist eine **gespeicherte Metrik** des Datasets (`SUM(revenue)`), `countries` eine
  **Ad-hoc-Metrik**.
- `Last quarter` wurde relativ zu „jetzt“ in `[2026-03-30, 2026-06-30)` aufgelöst und auf die
  Zeitspalte des Datasets (`order_date`) angewendet. `from_dttm`/`to_dttm` enthalten die Grenzen als
  Epoch-Millisekunden.
- `query` zeigt das SQL mit eingesetzten Werten. Ausgeführt wurde es mit gebundenen Parametern.

**Dieselbe Abfrage als CSV** (`"result_format": "csv"`):

```text
HTTP/1.1 200
Content-Disposition: attachment; filename="sales.csv"
Content-Type: text/csv;charset=utf-8

region,total_revenue
AMER,1440210.04
APAC,1018032.66
EMEA,1528442.5
LATAM,617234.68
```

(Ohne Zeitfilter und Kanal-Filter, daher andere Zahlen.)

**Werte einer Spalte für einen Filter**, gesucht wird ohne Rücksicht auf Groß- und Kleinschreibung:

```bash
curl 'http://localhost:8080/api/v1/dataset/1/column/country/values?search=an&limit=3'
```

```json
{ "result": ["Canada", "France", "Germany"], "count": 4 }
```

`count` ist die Zahl aller Treffer vor dem Limit.

**Ein Dashboard per Slug:**

```bash
curl http://localhost:8080/api/v1/dashboard/sales-overview
```

liefert Titel, Layout (`position_json`), native Filter (`json_metadata`) und die Chart-IDs.

## 2.3 Das Frontend anbinden

In einem zweiten Terminal, aus dem Repository-Wurzelverzeichnis:

```bash
cd apps/demo
VITE_MOCK_API=false QD_API_PROXY=http://localhost:8080 pnpm quasar dev
```

In PowerShell:

```powershell
cd apps/demo
$env:VITE_MOCK_API = "false"; $env:QD_API_PROXY = "http://localhost:8080"; pnpm quasar dev
```

Die Demo-App läuft auf `http://localhost:9000` (oder dem nächsten freien Port). Der Dev-Server leitet
alle Anfragen an `/api` an das Backend weiter, der Browser sieht nur einen Origin. CORS spielt deshalb
keine Rolle, und es ist egal, auf welchem Port das Frontend landet. Läuft das Backend auf einem
anderen Port (`bootRun --args='--server.port=8082'`), passe `QD_API_PROXY` an.

Der Proxy entfernt den `Origin`-Header des Browsers. Ohne das würde Spring POST- und PUT-Anfragen
(Abfragen, Speichern) als Cross-Origin-Anfragen ansehen, weil der weitergeleitete `Host` auf das
Backend zeigt, und mit 403 ablehnen.

**Alternative ohne Proxy:** Das Frontend ruft das Backend direkt auf
(`VITE_API_BASE_URL=http://localhost:8080` statt `QD_API_PROXY`). Dann muss das Backend den Origin
des Frontends per CORS erlauben. Der Demo-Server erlaubt `http://localhost:9000`
(`quasar-dashboard.cors.allowed-origins` in `application.yml`). Landet das Frontend auf einem anderen
Port, antwortet das Backend mit 403. Gib den Origin dann beim Start mit:

```bash
./gradlew :quasar-dashboard-backend-demo:bootRun --args='--quasar-dashboard.cors.allowed-origins=http://localhost:9001'
```

> **Hinweis:** Gespeicherte Charts und Dashboards liegen in der In-Memory-Datenbank und sind nach
> einem Neustart weg. Für dauerhafte Daten nimm das PostgreSQL-Profil.

## 2.4 Mit PostgreSQL

```bash
createdb quasar_dashboard
QD_DB_URL=jdbc:postgresql://localhost:5432/quasar_dashboard \
QD_DB_USER=postgres QD_DB_PASSWORD=geheim \
  ./gradlew :quasar-dashboard-backend-demo:bootRun --args='--spring.profiles.active=postgres'
```

Beim ersten Start entstehen die Schemas `public`, `hr`, `main` mit den Fakten-Tabellen und die
Tabellen `qd_*`. Weitere Starts lassen vorhandene Daten unverändert: Fakten werden nur geladen, wenn
eine Tabelle leer ist, Metadaten nur, wenn `qd_database` leer ist.

## 2.5 Bauen und testen

```bash
cd backend
./gradlew build                                         # kompilieren (-Werror), alle Tests, Abdeckungsprüfung
./gradlew :quasar-dashboard-backend:test --tests '*OracleTest'
./gradlew publishToMavenLocal                           # Bibliotheken nach ~/.m2 (für Host-Projekte)
```

Der erste Build lädt ein eingebettetes PostgreSQL 18 für die PostgreSQL-Tests herunter, Docker ist
nicht nötig. Testbericht: `quasar-dashboard-backend/build/reports/tests/test/index.html`,
Abdeckung: `quasar-dashboard-backend/build/reports/jacoco/test/html/index.html`.

## 2.6 Projektstruktur

```text
backend/
├── build.gradle.kts                  gemeinsame Einstellungen (Toolchain 21, -Werror, JaCoCo, Publishing)
├── settings.gradle.kts               Module, mavenCentral
├── gradle/libs.versions.toml         Versionskatalog (Spring Boot 4.1.1, embedded-postgres)
├── quasar-dashboard-backend/         die Bibliothek
│   ├── src/main/java/de/jentsch/quasardashboard/
│   │   ├── autoconfigure/            Auto-Konfiguration, Properties
│   │   ├── datasource/               AnalyticsDataSourceProvider
│   │   ├── dashboard/                Positions (Layout-Operationen)
│   │   ├── error/                    ApiException, QueryValidationException
│   │   ├── json/                     JsonNodes (null-sichere Helfer)
│   │   ├── list/                     ListQuery, ListSpec (Listen mit ?q=)
│   │   ├── metadata/                 Repositories, MetadataStore, Schema-Initialisierung
│   │   ├── model/                    Ressourcen-Records (Dataset, Chart, Dashboard …)
│   │   ├── query/                    QueryObject, QueryCompiler, QueryExecutor, ResultCache, CsvWriter
│   │   ├── service/                  ChartDataService, ChartService, DashboardService, DatasetService
│   │   ├── sql/                      SqlDialect, PostgresDialect, H2Dialect, Sql
│   │   ├── time/                     TimeRange, TimeGrain
│   │   └── web/                      Controller, Fehlerbehandlung, Antwort-Hüllen
│   ├── src/main/resources/
│   │   ├── META-INF/spring/…AutoConfiguration.imports
│   │   └── de/jentsch/quasardashboard/metadata/schema.sql
│   └── src/test/                     API-, Orakel-, Unit- und PostgreSQL-Tests
├── quasar-dashboard-backend-sample-data/   SampleData + metadata.json + facts/*.csv.gz
└── quasar-dashboard-backend-demo/          DemoApplication + application.yml
```

Weiter mit dem [Integrationsguide](03-integrationsguide.md). Wer am Backend selbst arbeitet, findet
Einrichtung, Debugging und Arbeitsabläufe in [Kapitel 12](12-am-backend-entwickeln.md).
