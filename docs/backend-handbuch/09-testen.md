# 9. Testen

## 9.1 Testaufbau der Bibliothek

```bash
cd backend
./gradlew build                                               # alles inkl. Abdeckungsprüfung
./gradlew :quasar-dashboard-backend:test                      # nur die Bibliothek
./gradlew :quasar-dashboard-backend:test --tests '*ChartDataApiTest'
./gradlew :quasar-dashboard-backend:test --tests '*OracleTest' --tests '*TimeRangeTest'
```

| Testklasse                              | Tests | Ebene           | Prüft                                                                                                                                                                          |
| --------------------------------------- | ----: | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `OracleTest`                            |    86 | API, H2         | Ergebnisse identisch mit der Referenz-Engine                                                                                                                                   |
| `PostgresOracleTest`                    |    86 | API, PostgreSQL | dieselben Fälle auf PostgreSQL 18 (`date_trunc`, `date_bin`, `COLLATE "C"`)                                                                                                    |
| `ChartDataApiTest`                      |    55 | API             | `POST /chart/data`, gespeicherte Abfragen, CSV, Cache, 45 parametrisierte 422-Fälle                                                                                            |
| `ChartApiTest`                          |    11 | API             | Chart-CRUD, Validierung, Dashboard-Verknüpfung, Löschen mit Aufräumen, 500 bei beschädigten Daten                                                                              |
| `ListApiTest`                           |    11 | API             | `?q=` für alle Ressourcen: Filter, Sortierung, Paginierung, 400                                                                                                                |
| `DashboardApiTest`                      |     7 | API             | Dashboard-CRUD, Slug, 409, Metadaten-Merge, Filter                                                                                                                             |
| `DatasetApiTest`                        |     4 | API             | Datasets, Spaltenwerte mit Suche, Limit und Filtern                                                                                                                            |
| `ValidationApiTest`                     |     9 | API             | Grenzfälle der Validierung: Bodys, Längen, Teil-Updates, gespeicherter `result_type`                                                                                           |
| `DashboardSlugRaceTest`                 |     3 | API             | Slug zwischen Prüfung und Schreiben vergeben: weiterhin 409 statt 500; andere Duplikate bleiben 500                                                                            |
| `WriteSafetyApiTest`                    |     6 | API             | `version`: Hochzählen, 409 bei veralteter Version, 400 bei ungültiger, Chart-Nebenwirkungen auf Dashboards; Datasource von `query_context`; CSV-Formeln und Dateiname          |
| `ConcurrentVersionTest`                 |     2 | API             | Ein gleichzeitiger Request schreibt zwischen Prüfung und `UPDATE`: 409 statt stillem Überschreiben                                                                             |
| `QueryLimitsApiTest`                    |     6 | API             | `query.max-row-limit`, Abfragen je Request, Timeout (504) für Abfragen und Wertelisten samt Zeitlimit an jeder Anweisung, `cache.max-rows-per-entry`, `expose-database-errors` |
| `PostgresApiTest`                       |   106 | API, PostgreSQL | alle API-Tests oben (außer Limits und Race) noch einmal auf PostgreSQL (`@Nested`)                                                                                             |
| `TimeRangeTest`                         |    40 | Unit            | Grammatik der Zeitbereiche, Kappung, Fehler                                                                                                                                    |
| `QueryUnitTest`                         |    12 | Unit            | SQL-Erzeugung je Dialekt, Typumwandlung, Wertnormalisierung, Cache, CSV                                                                                                        |
| `QueryCompilerEdgeCaseTest`             |    11 | Unit            | Strukturfehler im `QueryObject`, Spaltenwerte, versteckte Metriken, Umwandlung ungewöhnlicher Werte                                                                            |
| `QueryExecutorTest`                     |     6 | Engine          | Ausführung auf H2: `CLOB`, Debug-Log, Konstantzeilen; restliche Java-Typen; CSV-Zellen; Timeout in ganzen Sekunden                                                             |
| `PositionsTest`                         |    31 | Unit            | Prüfung und Bearbeitung von `position_json` und `json_metadata`                                                                                                                |
| `ListQueryTest`                         |     7 | Unit            | `q`-Parameter und seine Übersetzung in SQL (`ListSpec`)                                                                                                                        |
| `JsonNodesTest`, `SqlTest`              | 4 + 3 | Unit            | JSON-Zugriffe und `String()`-Semantik; Anzeige-SQL, Dialekterkennung                                                                                                           |
| `MetadataStoreTest`                     |     5 | Engine          | Hilfsfunktionen des Metadatenspeichers, Zeitstempel                                                                                                                            |
| `TemporalColumnTypesTest`               |     3 | Engine          | `timestamptz`/`TIMESTAMP WITH TIME ZONE` und `DATE` auf PostgreSQL und H2                                                                                                      |
| `SchemaUpgradeTest`                     |     2 | Engine          | `schema.sql` ergänzt `version` in einer Datenbank ohne diese Spalte (H2 und PostgreSQL)                                                                                        |
| `ApiExceptionHandlerTest`               |     1 | Unit            | Welche Datenbankfehler als Zeitüberschreitung gelten (Typ, SQLSTATE 57014)                                                                                                     |
| `AutoConfigurationTest`                 |     9 | Kontext         | Bedingungen, Properties, eigene Beans der Anwendung, Ersatz-Beans, unbekannte Datenbank, Cache-Ablauf bei `fixed-now`                                                          |
| `SampleDataTest`, `DemoApplicationTest` | 2 + 2 | Unit, Kontext   | CSV-Parser der Beispieldaten; Demo startet, CORS für Vite                                                                                                                      |

Insgesamt 530 Tests, dazu 16 und 58 in den beiden Beispielanwendungen. Die Abdeckung der Bibliothek liegt bei 99,9 % der Anweisungen und 99 % der
Zweige. Offen sind vor allem Schutzabfragen, die über die API nicht erreichbar sind (etwa ein fehlender
Request-Body nach der Prüfung im Controller), und Zeilen, die eine Ausnahme werfen: JaCoCo zählt
einen Aufruf, der wirft, nicht als ausgeführt. `jacocoTestCoverageVerification` lässt den Build
unter 90 % Zeilen- oder 80 % Zweigabdeckung scheitern.

**Gemeinsame Infrastruktur** (`src/test/java/de/jentsch/quasardashboard/support/`):

| Klasse                     | Aufgabe                                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ApiTest`                  | Basis aller API-Tests: `@SpringBootTest` mit `TestApplication`, MockMvc-Helfer `get/post/put/delete`, setzt vor **jedem** Test Beispieldaten und Cache zurück |
| `EmbeddedPostgresDatabase` | Ein eingebettetes PostgreSQL (zonky, ohne Docker) für den ganzen Testlauf; `register()` biegt `spring.datasource` darauf um                                   |
| `ResultAssertions`         | Vergleicht `QueryResult`s mit Toleranz 1e-9 für Gleitkomma, optional ohne Reihenfolge                                                                         |

Die Tests laufen mit `user.timezone=UTC` und englischer Locale. Ergebnisse dürfen nie von der
Zeitzone des Rechners abhängen. `TemporalColumnTypesTest` stellt die Session-Zeitzone deshalb
explizit ein.

## 9.2 Orakel-Tests

Die Orakel-Tests sichern die Gleichheit mit dem Mock-Backend, also der Spezifikation:

```mermaid
flowchart LR
  ts[export-backend-fixtures.export.ts<br/>86 Abfragen] -->|Referenz-Engine| cases[oracle/cases.json<br/>Abfrage + erwartetes Ergebnis]
  ts -->|Seed| sample[sample-data<br/>metadata.json + facts/*.csv.gz]
  cases --> ot[OracleTest / PostgresOracleTest]
  sample --> ot
  ot -->|POST /chart/data| be[Java-Backend]
```

- Das Exportskript (`packages/mock-backend/scripts/`) führt jede Abfrage mit der Referenz-Engine aus
  und speichert Abfrage, erwartetes Ergebnis und eine **Ordnungsangabe**: `exact`, wenn die
  Reihenfolge eindeutig ist, sonst `unordered`. Bei Gleichstand in den Sortierschlüsseln sortieren
  die beiden Engines unterschiedlich (ADR-026). Das Skript bricht ab, wenn `row_offset`/`row_limit`
  eine Gruppe gleichwertiger Zeilen zerschneiden würde, weil das Ergebnis dann nicht vergleichbar wäre.
- Der Test schickt jede Abfrage an `POST /chart/data` und vergleicht `colnames`, `coltypes`,
  `rowcount`, `data`, angewendete und abgelehnte Filter sowie die Zeitgrenzen.
- Neue Fälle: in `export-backend-fixtures.export.ts` ergänzen, dann

```bash
pnpm --filter @jentsch/mock-backend export:backend-fixtures
cd backend && ./gradlew :quasar-dashboard-backend:test --tests '*OracleTest'
```

Der Export ist deterministisch (Seed 42, festes „jetzt“). Ein erneuter Export ohne Änderungen erzeugt
byte-gleiche Dateien.

## 9.3 Einen API-Test schreiben

```java
class MyFeatureApiTest extends ApiTest {

    @Test
    void ordersRegionsByRevenue() {
        Response res = post("/chart/data", Map.of(
                "datasource", Map.of("id", 1, "type", "table"),
                "queries", List.of(Map.of(
                        "columns", List.of("region"),
                        "metrics", List.of("total_revenue"),
                        "orderby", List.of(List.of("total_revenue", false)))),
                "result_format", "json",
                "result_type", "full"));
        assertThat(res.status()).isEqualTo(200);
        assertThat(res.body().at("/result/0/data/0/region").stringValue()).isEqualTo("EMEA");
    }
}
```

- `ApiTest` stellt vor jedem Test den Ausgangszustand der Beispieldaten her. Tests sind unabhängig
  und dürfen anlegen, ändern und löschen.
- Soll der Test auch auf PostgreSQL laufen, trage die Klasse als `@Nested` in `PostgresApiTest` ein.
- Für reine Compiler-Logik ist ein Unit-Test schneller: `QueryCompiler.compile(dataset, QueryObject.parse(json), "full", new PostgresDialect(), NOW)`
  und Prüfung von `main().text()` und `main().params()` (siehe `QueryUnitTest`).

## 9.4 Tests in der Host-Anwendung

Die Bibliothek ist getestet. In der Anwendung lohnt es sich, die **Nahtstellen** zu prüfen:

| Was                              | Wie                                                                                             |
| -------------------------------- | ----------------------------------------------------------------------------------------------- |
| Schema und Registrierung         | Nach dem Start: Zeilen in `qd_dataset`; zweiter Lauf der Registrierung ändert nichts            |
| Routing der Datenquellen         | `GET /dataset/{id}` → richtige `database`; `POST /chart/data` liefert Zahlen aus der Analyse-DB |
| Gespeicherte Metriken            | Jede Metrik einmal abfragen: findet Tippfehler im SQL, bevor Nutzer sie sehen                   |
| Rechte                           | anonym 401, Viewer liest und fragt ab, Viewer schreibt nicht (403), Editor schreibt             |
| CORS                             | Preflight vom erlaubten Origin ohne Token → 200 mit `Access-Control-Allow-Origin`               |
| Dataset-Rechte (falls vorhanden) | verbotene Abfrage, Spaltenwerte und gespeicherter Chart → 403                                   |

Ein vollständiges Beispiel steht im
[Integrationsguide, Schritt 8](03-integrationsguide.md#schritt-8-integration-testen) und lauffähig in
der Beispielanwendung
[`backend/examples/reporting-service`](../../backend/examples/reporting-service/README.md):

```bash
cd backend
./gradlew -p examples/reporting-service build   # 16 Tests, gegen den aktuellen Bibliothekscode
```

Die Beispielanwendung ist ein eigener Gradle-Build und läuft nicht in `./gradlew build` mit. Nach
Änderungen an öffentlichen Klassen der Bibliothek (`DatasetRepository`, `ChartDataService`,
`SqlDialect`, Modelle) solltest du sie zusätzlich bauen.

**Alle gespeicherten Metriken prüfen.** Dieser Test fragt jede registrierte Metrik einmal ab:

```java
@Test
void everySavedMetricRuns(@Autowired DatasetRepository datasets, @Autowired ChartDataService chartData,
        @Autowired JsonMapper mapper) {
    for (long id : List.of(1L, 2L)) {
        Dataset dataset = datasets.find(id).orElseThrow();
        for (DatasetMetric metric : dataset.metrics()) {
            ObjectNode context = mapper.createObjectNode();
            context.putObject("datasource").put("id", id).put("type", "table");
            context.putArray("queries").addObject().putArray("columns");
            ((ObjectNode) context.get("queries").get(0)).putArray("metrics").add(metric.metricName());
            context.put("result_format", "json").put("result_type", "full");
            assertThatCode(() -> chartData.run(context, null)).as(metric.metricName()).doesNotThrowAnyException();
        }
    }
}
```

**Testdatenbank:** H2 genügt für die meisten Tests, wenn die Analyse-Tabellen in H2 mit
`DATABASE_TO_LOWER=TRUE` nachgebaut werden können. Für datenbankspezifisches SQL in Metriken
(`date_part`, `FILTER (WHERE …)`) teste gegen echtes PostgreSQL, etwa mit `io.zonky.test:embedded-postgres`
wie die Bibliothek oder mit Testcontainers.

**Uhrzeit festhalten:** Für Tests mit relativen Zeitbereichen setzt du
`quasar-dashboard.fixed-now=2026-06-30T00:00:00Z` in den Test-Properties oder eine eigene Bean
`quasarDashboardClock`.
