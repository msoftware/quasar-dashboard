# 13. Implementierungsdetails

Dieses Kapitel geht eine Ebene tiefer als [Kapitel 7](07-architektur-und-code.md). Es beschreibt,
**wie** die einzelnen Teile intern arbeiten: welche Datenstrukturen sie nutzen, welche SQL-Formen sie
erzeugen, wie Werte umgewandelt werden und wo Zustand liegt. Die Semantik der Abfragen aus Sicht der
API steht in [Kapitel 6](06-query-engine.md), die Bean-Übersicht in
[Kapitel 4.3](04-konfiguration.md#43-beans). Warum die Dinge so gebaut sind, begründet
[Kapitel 14](14-architekturentscheidungen.md).

Pfade sind relativ zu `backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/`.

**Inhalt**

- [13.1 Verdrahtung](#131-verdrahtung)
- [13.2 HTTP-Schicht](#132-http-schicht)
- [13.3 Validierung in zwei Stufen](#133-validierung-in-zwei-stufen)
- [13.4 Der Query-Compiler von innen](#134-der-query-compiler-von-innen)
- [13.5 Ausführung und Wertabbildung](#135-ausführung-und-wertabbildung)
- [13.6 Ergebnis-Cache](#136-ergebnis-cache)
- [13.7 Metadaten-Speicher](#137-metadaten-speicher)
- [13.8 Listen mit `?q=`](#138-listen-mit-q)
- [13.9 Schreibende Abläufe](#139-schreibende-abläufe)
- [13.10 Zeit](#1310-zeit)
- [13.11 Dialekte](#1311-dialekte)
- [13.12 Spaltenwerte für Filter](#1312-spaltenwerte-für-filter)
- [13.13 Zustand und Nebenläufigkeit](#1313-zustand-und-nebenläufigkeit)
- [13.14 Feinheiten, die man kennen sollte](#1314-feinheiten-die-man-kennen-sollte)

## 13.1 Verdrahtung

Die Bibliothek nutzt **kein Component Scanning**. Alles entsteht in
`autoconfigure/QuasarDashboardAutoConfiguration`:

- **Beans** über `@Bean`-Methoden mit Konstruktor-Injektion. Die Klassen selbst tragen keine
  Spring-Annotationen (Ausnahme: Controller und `ApiExceptionHandler`). Repositories, Services,
  Compiler und Executor lassen sich deshalb ohne Spring-Kontext instanziieren und testen.
- **Controller** über `@Import`. Ihr Pfad kommt aus einem Platzhalter im Mapping:
  `@RequestMapping("${quasar-dashboard.api-prefix:/api/v1}")`. Einen eigenen `HandlerMapping`-Mechanismus
  gibt es nicht.
- **Ersetzbare Beans** sind mit `@ConditionalOnMissingBean` markiert. Uhr und `JsonMapper` werden
  **per Name** gesucht (`quasarDashboardClock`, `quasarDashboardJsonMapper`) und per `@Qualifier`
  injiziert. Eine `Clock`-Bean der Anwendung für andere Zwecke greift so nicht versehentlich.
- **Fallbacks für fehlende Infrastruktur:** Fehlt ein `PlatformTransactionManager`, nutzt die
  Bibliothek einen `DataSourceTransactionManager` auf der primären `DataSource`
  (`ObjectProvider.getIfAvailable(…)`). Für den `JsonMapper` gibt es zwei Bean-Methoden mit demselben
  Bean-Namen `quasarDashboardJsonMapper`: Mit `@ConditionalOnBean(JsonMapper.class)` übernimmt die
  eine den `JsonMapper` der Anwendung, mit `@ConditionalOnMissingBean(JsonMapper.class)` baut die
  andere einen eigenen (`JsonMapper.builder().build()`). Ein `ObjectProvider` taugt hier nicht: Ohne
  `JsonMapper` der Anwendung fände er nur die Bean selbst, und der Kontextstart scheiterte. Eine
  eigene Bean `quasarDashboardJsonMapper` der Anwendung hat weiterhin Vorrang.
- **Dialekte** sammelt `ObjectProvider<SqlDialect>.orderedStream()` ein. Dadurch landen eigene Dialekte
  mit `@Order` vor den eingebauten.
- **CORS** registriert ein `WebMvcConfigurer`, aber nur, wenn
  `@ConditionalOnExpression("!'${quasar-dashboard.cors.allowed-origins:}'.isEmpty()")` zutrifft. Ohne
  Origins entsteht also gar kein Mapping, und Spring Security oder die Anwendung bleiben allein
  zuständig.

Die Reihenfolge `@AutoConfiguration(after = {DataSourceAutoConfiguration, …TransactionManager…,
JacksonAutoConfiguration})` sorgt dafür, dass die Bedingungen `@ConditionalOnBean(DataSource.class)`
und die `ObjectProvider` die Beans der Anwendung bereits sehen.

## 13.2 HTTP-Schicht

**Bodies als `String`.** Alle schreibenden Endpunkte nehmen `@RequestBody(required = false) String`
entgegen. `RequestSupport.body` parst selbst und wirft bei leerem oder ungültigem JSON
`400 "Request body must be valid JSON"`. Das hat zwei Effekte: Der `Content-Type` spielt keine Rolle
(auch `text/plain` funktioniert, wie bei der Referenz), und Spring wirft keine eigenen
`HttpMessageNotReadableException`s mit abweichendem Fehlerformat.

**IDs als `String`.** Pfadvariablen sind ebenfalls `String`. `RequestSupport.id` akzeptiert nur
positive ganze Zahlen; alles andere (`/chart/abc`, `/chart/0`) ergibt **404** `"Chart not found"`, nicht 400. So verhält sich auch das Mock-Backend. Dashboards sind die Ausnahme: `/dashboard/{idOrSlug}`
versucht zuerst eine ID, sonst einen Slug.

**Zwei Pfade für Listen und Anlegen.** `@GetMapping({"/chart/", "/chart"})`: Superset nutzt den
Schrägstrich am Ende, viele Clients lassen ihn weg. Spring 6+ behandelt sie nicht mehr gleich, daher
sind beide Varianten gemappt.

**Antwort-Hüllen** sind Records in `web/Responses`:

| Record               | JSON                                                                        | Verwendet für                    |
| -------------------- | --------------------------------------------------------------------------- | -------------------------------- |
| `Single<T>`          | `{"id": …, "result": …}`                                                    | Einzelressource, Anlegen, Ändern |
| `Page<T>`            | `{"count": …, "ids": […], "result": […]}`                                   | Listen                           |
| `Result<T>`          | `{"result": …}`                                                             | `POST /chart/data`, `/charts`    |
| `ColumnValues`       | `{"result": […], "count": …}`                                               | Spaltenwerte                     |
| `Message`            | `{"message": "OK"}`                                                         | Löschen                          |
| `Error`, `ErrorItem` | `{"message": …}`, bei 422/500 zusätzlich `"errors": [{"error_type": …, …}]` | Alle Fehler                      |

**CSV-Antworten** baut `RequestSupport.csv` als `ResponseEntity<byte[]>` mit
`text/csv; charset=utf-8`. Der Dateiname steht in `Content-Disposition`: Bei reinem ASCII als
`filename="…"` (Anführungszeichen werden zu `'`), sonst nach RFC 6266 als `filename*=UTF-8''…`.
`Content-Disposition` ist im CORS-Mapping als `exposedHeaders` freigegeben, damit das Frontend den
Namen lesen kann.

**Fehlerabbildung.** `ApiExceptionHandler` ist ein `@RestControllerAdvice(assignableTypes = {…vier
Controller…})` mit `@Order(HIGHEST_PRECEDENCE)`:

| Ausnahme                                  | Status                           | Körper                                                                                                                                      | Log     |
| ----------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `ApiException`                            | aus der Ausnahme (400, 404, 409) | `message`: Text oder Feldfehler-Map, ohne `errors`                                                                                          | –       |
| `QueryValidationException`                | 422                              | `message` + ein `errors[]`-Eintrag mit `error_type`, `level: "error"`, `extra`                                                              | –       |
| `DataAccessException`, Zeitüberschreitung | 504                              | `"The query took too long and was cancelled (reference …)."`, `error_type: BACKEND_TIMEOUT_ERROR`                                           | `WARN`  |
| `DataAccessException`                     | 500                              | `"Database error (reference …)"`, mit `expose-database-errors` `"Database error: <tiefste Ursache>"`; `error_type: GENERIC_DB_ENGINE_ERROR` | `WARN`  |
| jede andere `RuntimeException`            | 500                              | `"Internal server error"`, `error_type: GENERIC_BACKEND_ERROR`                                                                              | `ERROR` |

**Zeitüberschreitung** erkennt `ApiExceptionHandler.isTimeout`: eine `QueryTimeoutException` von
Spring, eine `SQLTimeoutException` in der Ursachenkette oder SQLSTATE `57014` (PostgreSQL bricht
`setQueryTimeout` und `statement_timeout` so ab). Die **Referenz** sind die ersten 8 Zeichen einer
UUID; sie steht in der Antwort und in der Logzeile (`Query failed [a1b2c3d4]`, `Query timed out […]`).

`ApiException` trägt ihren Körper als `Object`: entweder einen Text (`"Chart not found"`) oder eine
`Map<String, List<String>>` (`{"slug": ["Slug already exists."]}`). Das entspricht Supersets
Marshmallow-Fehlern.

## 13.3 Validierung in zwei Stufen

| Stufe    | Wo                                                                                                   | Fehler                           | Verhalten                                                             |
| -------- | ---------------------------------------------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------- |
| Umschlag | `ChartDataService.validate`, `ChartService.validate`, `DashboardService.validate`, `ListQuery.parse` | 400 (`ApiException`)             | **Sammelt** alle Feldfehler in einer `LinkedHashMap` und wirft einmal |
| Abfrage  | `QueryObject.parse`, `QueryCompiler.compile`                                                         | 422 (`QueryValidationException`) | Bricht beim **ersten** Fehler ab                                      |

Die Aufteilung folgt der Referenz: Fehler im `QueryContext`-Umschlag (`datasource`, `queries`,
`result_format`, `result_type`) sind Formularfehler, Fehler in einer Abfrage sind semantisch. Auch
**strukturelle** Fehler in einem `QueryObject` (`"columns" must be an array`) ergeben 422, nicht 400.

`QueryValidationException` kennt die `error_type`-Konstanten (`INVALID_COLUMN_ERROR`,
`INVALID_METRIC_ERROR`, `INVALID_OPERATOR_ERROR`, `INVALID_TIME_RANGE_ERROR`,
`INVALID_TIME_GRAIN_ERROR`, `INVALID_ORDERBY_ERROR`, `DUPLICATE_METRIC_LABEL_ERROR`, sonst
`INVALID_QUERY_ERROR`) und optional `extra`, etwa `{"column": "regoin"}`.

Für Teil-Updates (`PUT`) läuft dieselbe Validierung mit `partial = true`: Ein Feld wird nur geprüft,
wenn es im Body **vorhanden** ist (`JsonNodes.has`, auch bei JSON-`null`).

## 13.4 Der Query-Compiler von innen

`query/QueryCompiler` ist eine `final`-Klasse mit privatem Konstruktor. `compile(…)` erzeugt pro
Aufruf eine Instanz, die `dataset`, `dialect` und `now` hält. Sie hat keinen weiteren Zustand und wird
nach dem Aufruf verworfen.

### Ablauf in `compile`

1. **Parameter:** `row_limit` 0…`maxRowLimit` (Standard 50 000, `query.max-row-limit`), fehlend oder
   `null` wird zu `maxRowLimit`; `row_offset` ≥ 0, `time_grain` gegen `TimeGrain.fromCode`.
2. **Modus:** `raw = metrics == null || resultType == samples`. Ohne Metriken (`metrics: null`) oder
   bei `samples` entstehen Rohzeilen.
3. **Metriken auflösen** (`resolve`): gespeicherte als `"(" + expression + ")"`, Ad-hoc-Metriken aus
   der Whitelist (`COUNT`, `COUNT_DISTINCT`, `SUM`, `AVG`, `MIN`, `MAX`). `AVG` castet über
   `dialect.toDouble`, damit Ganzzahlspalten nicht ganzzahlig mitteln. Doppelte Labels → 422.
4. **Spalten prüfen**: Jede Spalte muss im Dataset existieren, darf aber nicht wie ein Metrik-Label
   heißen. Bei Rohzeilen ohne Spalten (und bei `samples` mit Metriken) werden alle Spalten gewählt.
5. **`WHERE` sammeln** in der inneren Klasse `Where` (siehe unten), zuerst der Zeitbereich der
   Abfrage, dann alle `TEMPORAL_RANGE`-Filter, dann die übrigen Filter.
6. **Verzweigen** in `compileRaw` oder `compileAggregate`.

### Der `Where`-Sammler

`Where` hält vier Dinge zusammen, die sonst getrennt durchgereicht werden müssten:

| Feld         | Inhalt                                                                         |
| ------------ | ------------------------------------------------------------------------------ |
| `conditions` | Liste von `Sql`-Bedingungen; `build()` verbindet sie als `WHERE (a) AND (b) …` |
| `applied`    | Spalten der angewendeten Filter (`LinkedHashSet`, Reihenfolge des Auftretens)  |
| `rejected`   | Abgelehnte Filter mit Grund (`no_temporal_column`, `not_in_datasource`)        |
| `from`, `to` | Schnittmenge aller Zeitgrenzen (`intersect`) für `from_dttm`/`to_dttm`         |

Ein Filter mit `isExtra: true` (aus nativen Dashboard-Filtern) auf eine Spalte, die das Dataset nicht
hat, wird **abgelehnt** und übersprungen. Ein normaler Filter auf eine unbekannte Spalte ergibt 422.

Bedingungen, die nie zutreffen können, werden als `1=0` erzeugt (`never()`), etwa `IN []`,
`IS TRUE` auf einer Nicht-Boolean-Spalte oder ein Vergleich mit `null`. `NOT IN []` wird zu
`IS NOT NULL`. So bleibt das SQL immer gültig.

### Aliase im erzeugten SQL

| Alias               | Bedeutung                                                    |
| ------------------- | ------------------------------------------------------------ |
| `qd_c0`, `qd_c1` …  | Gruppierungsspalten in der Reihenfolge von `columns`         |
| `qd_m0`, `qd_m1` …  | Sichtbare Metriken in der Reihenfolge von `metrics`          |
| `qd_h0`, `qd_h1` …  | Versteckte Metriken, nur zum Sortieren oder Ranken berechnet |
| `qd_t`              | Die Fakten-Tabelle, wenn ein Top-N-Join folgt                |
| `qd_top`, `qd_s0` … | Unterabfrage der Top-N-Serien und ihre Spalten               |
| `qd_v`, `qd_values` | Spaltenwerte-Endpunkt                                        |

Die Ergebnisnamen (`region`, `revenue`) entstehen **nicht** im SQL, sondern aus der `Output`-Liste
von `CompiledQuery`: ein Eintrag je SQL-Spalte, mit Name, `type_generic` und `hidden`. Der Executor
liest Spalte _i_ des `ResultSet` und legt sie unter dem Namen von `outputs[i]` ab, versteckte
überspringt er. Metrik-Labels dürfen dadurch beliebige Zeichen enthalten, ohne dass sie als
SQL-Bezeichner gequotet werden müssten.

### Sortierschlüssel und versteckte Metriken

`orderby` kann eine Spalte, ein Metrik-Label oder ein Metrik-Objekt nennen. Der Compiler übersetzt
jeden Eintrag in eine **Position** in der `SELECT`-Liste (`record Key(int position, boolean
ascending)`) und sortiert per Ordinalzahl (`ORDER BY 2 DESC NULLS LAST`). Ist die Metrik nicht
ausgewählt, berechnet `extraMetric` sie als versteckte Spalte `qd_hN` mit. Dieselbe Metrik wird nur
einmal angelegt, auch wenn sie in `orderby` und `series_limit_metric` vorkommt.

Danach werden alle Gruppierungsspalten aufsteigend angehängt, soweit sie nicht schon sortieren.
Doppelte Positionen werden nur beim ersten Auftreten ausgegeben. Ergebnis: Die Reihenfolge ist immer
vollständig bestimmt ([14, BE-09](14-architekturentscheidungen.md#be-09-gleichstände-über-die-gruppenschlüssel-auflösen)).

### Top-N-Serien

Bei `series_limit > 0` und mindestens zwei Spalten (die erste ist die X-Achse, die übrigen bilden die
Serie) entsteht ein `JOIN` auf eine Unterabfrage:

```sql
SELECT … FROM "public"."sales" qd_t
JOIN (SELECT "region" COLLATE "C" AS qd_s0 FROM "public"."sales" WHERE (…)
      GROUP BY "region" COLLATE "C"
      ORDER BY (SUM(revenue)) DESC NULLS LAST, 1 ASC NULLS LAST LIMIT 3) qd_top
  ON "region" COLLATE "C" IS NOT DISTINCT FROM qd_top.qd_s0
WHERE (…) GROUP BY … ORDER BY …
```

- Die Unterabfrage nutzt dieselben `WHERE`-Bedingungen. Der `Sql.Builder` hängt das `WHERE`-Fragment
  zweimal an, die Parameter erscheinen deshalb doppelt und in der richtigen Reihenfolge.
- `IS NOT DISTINCT FROM` lässt auch die Serie `NULL` durch den Join.
- Gleichstand im Ranking entscheidet die Serie selbst (`1 ASC`), damit die Auswahl stabil ist.

### Wo die binäre Sortierung greift

`dialect.binaryCollation(…)` (PostgreSQL: `COLLATE "C"`) umschließt Textspalten an genau diesen
Stellen: Gruppierungsausdrücke, Sortierung von Rohzeilen, Vergleiche `<`, `>`, `<=`, `>=` und die
Spaltenwerte. **Nicht** bei `==`/`!=` und `IN`: Gleichheit ist bei deterministischen Kollationen
ohnehin bytegenau, und so bleiben Indizes auf der Spalte nutzbar.

### `LIKE` und Escaping

Bei `LIKE`/`ILIKE`-Filtern sind `%` und `_` Platzhalter, alle anderen Zeichen wörtlich. Der Compiler
verdoppelt dazu nur das Escape-Zeichen `\` und hängt `ESCAPE '\'` an. Die freie Suche
(Spaltenwerte, Listen mit `ct`/`sw`) escapet zusätzlich `%` und `_` (`Sql.escapeLike`), weil der
Nutzer dort keinen Platzhalter meint. Nicht-Text-Spalten werden für `LIKE` per `dialect.toText`
gecastet.

### Typumwandlung der Filterwerte

`QueryCompiler.coerce` bringt jeden Filterwert auf den Typ der Spalte, bevor er als Parameter
gebunden wird:

| `type_generic` | Akzeptiert                                  | Gebunden als        |
| -------------- | ------------------------------------------- | ------------------- |
| 0 numerisch    | Zahl oder Text mit Zahl (`"12.5"`)          | `BigDecimal`        |
| 2 zeitlich     | Epoch-ms (Ganzzahl) oder ISO-Text           | UTC-`LocalDateTime` |
| 3 boolesch     | `true`/`false`, `"true"`/`"false"`, `1`/`0` | `Boolean`           |
| 1 Text, sonst  | jeder Skalar, als Text                      | `String`            |

Passt ein Wert nicht, gibt es 422 mit einer Meldung wie `Value "abc" is not numeric for column
"amount"`.

### Sonderfall: weder Spalten noch Metriken

Eine Aggregat-Abfrage ohne Spalten und ohne Metriken erzeugt **kein SQL**. `CompiledQuery.constantRow`
ist dann `true`, der Executor liefert eine leere Zeile (unter Beachtung von Limit und Offset). Die
Referenz verhält sich genauso.

## 13.5 Ausführung und Wertabbildung

`query/QueryExecutor.execute` ist zustandslos:

- `result_type: "query"` führt nichts aus und liefert nur `query` (das angezeigte SQL).
- Sonst: ein `JdbcTemplate` auf der `DataSource` mit `setQueryTimeout` (aus `query.timeout`, auf
  ganze Sekunden aufgerundet, `0` = keins), darum `JdbcClient.create(template)`; beide pro Aufruf neu
  und leichtgewichtig. Diesen Client liefert `QueryExecutor.client(dataSource)`; auch die Wertelisten
  (13.12) nutzen ihn, damit jede Anweisung auf den Analysedaten dasselbe Zeitlimit hat. Die Abfrage
  läuft mit einem `RowCallbackHandler`, der jede Zeile über die `Output`-Liste in eine
  `LinkedHashMap` überträgt.
- Bei `samples` folgt ein zweites Statement `SELECT COUNT(*) …` mit denselben Bedingungen, damit
  `rowcount` die Gesamtzahl der Rohzeilen nennt, nicht nur die gelieferten 100 oder `row_limit`.
- Mit `DEBUG` für `QueryExecutor` wird das SQL vor der Ausführung geloggt.

### JDBC-Typ → Java-Objekt

`value(rs, md, index, typeGeneric)` liest **nicht** generisch per `getObject(index)`, sondern je
JDBC-Typ mit einer festen Zielklasse. Die JVM-Zeitzone spielt dadurch keine Rolle:

| JDBC-Typ                  | Gelesen als                                                                      |
| ------------------------- | -------------------------------------------------------------------------------- |
| `TIMESTAMP`               | `LocalDateTime`; bei Typname `timestamptz` / `… with time zone` `OffsetDateTime` |
| `TIMESTAMP_WITH_TIMEZONE` | `OffsetDateTime`                                                                 |
| `DATE`                    | `LocalDate`                                                                      |
| `CLOB`, `NCLOB`           | `String`                                                                         |
| alles andere              | `getObject(index)`                                                               |

Die Sonderbehandlung von `TIMESTAMP` mit Typnamen ist nötig, weil PgJDBC `timestamptz` als
`Types.TIMESTAMP` meldet, aber nur in einen Offset-Typ umwandeln kann.

### Java-Objekt → JSON-Wert (`normalize`)

| Eingabe                                | Ausgabe                                                          |
| -------------------------------------- | ---------------------------------------------------------------- |
| `LocalDateTime`                        | Epoch-ms, als UTC-Wandzeit interpretiert                         |
| `LocalDate`                            | Epoch-ms von Mitternacht UTC                                     |
| `OffsetDateTime`, `java.util.Date`     | Epoch-ms des Zeitpunkts                                          |
| `Integer`, `Long`, `Short`, `Byte`     | `long`                                                           |
| `BigInteger`                           | `long`, wenn < 63 Bit, sonst `double`                            |
| `BigDecimal`                           | `long`, wenn ganzzahlig und ≤ 18 Stellen, sonst `number(double)` |
| `Double`, `Float`                      | `number(double)`                                                 |
| `Boolean`, `String`                    | unverändert                                                      |
| andere `Number` bei numerischer Spalte | `number(double)`                                                 |
| sonst                                  | `toString()`                                                     |

`number(d)` rundet auf **15 signifikante Stellen** (`MathContext(15)`), wandelt `NaN`/`Infinity` in
`null` und gibt ganzzahlige Werte unterhalb 2^53 als `long` aus. Damit wird `0.1 + 0.2` zu `0.3`, und
`SUM` über `NUMERIC(12,2)` liefert `300` statt `300.00`, wie die Referenz-Engine in JavaScript.

### Angezeigtes SQL

`Sql.display()` setzt die Parameter als Literale in den Text ein, **nur zur Anzeige**. Ein kleiner
Zustandsautomat überspringt `?` innerhalb von `'…'`-Strings und `"…"`-Bezeichnern. Literale:
`NULL`, Zahlen (`BigDecimal.toPlainString`), `TRUE`/`FALSE`, Zeitpunkte als
`'yyyy-MM-dd HH:mm:ss'`, Text mit verdoppelten `'`. Ausgeführt wird immer `text` mit `params`.

### CSV

`CsvWriter` schreibt RFC 4180: Komma, CRLF, Kopfzeile aus `colnames`. Zellen werden gequotet, wenn
sie `"`, `,`, CR oder LF enthalten **oder** mit Leerzeichen beginnen oder enden. Zeitwerte erscheinen
als ISO-8601 (`2026-06-29T00:00:00.000Z`), Gleitkommazahlen ohne Exponent wie in JavaScript
(`1.0E7` → `10000000`). Exportiert wird nur die **erste** Abfrage eines `QueryContext`.

Textzellen, die mit einem Zeichen aus `FORMULA_START` (`=`, `+`, `-`, `@`, Tab, CR) beginnen, bekommen
ein führendes `'`, danach gilt die normale Quotierung. Zahlen durchlaufen diesen Zweig nicht, `-5`
bleibt also `-5`. Den Dateinamen bereinigt `RequestSupport.csv` (Steuerzeichen, `"` und `\`
entfernt), bevor er in `Content-Disposition` landet.

## 13.6 Ergebnis-Cache

`query/ResultCache` ist eine `LinkedHashMap` mit `accessOrder = true` und überschriebenem
`removeEldestEntry`, also ein LRU. Alle Methoden sind `synchronized`.

- **Schlüssel** (`ChartDataService.run`): `datasetId | result_type | <QueryObject als JSON-Text> |
from_dttm | to_dttm`. Die aufgelösten Zeitgrenzen gehören dazu, damit „Last week“ nach Mitternacht
  einen neuen Eintrag bekommt.
- **Ablauf:** Jeder Eintrag merkt sich `expires = clock.instant() + ttl`. Abgelaufene Einträge werden
  erst beim nächsten `get` entfernt, es gibt keinen Hintergrund-Thread.
- **Treffer** liefern `QueryResult.cached()`, eine Kopie mit `is_cached: true`.
  `queried_dttm` bleibt der Zeitpunkt der ursprünglichen Ausführung.
- **`force: true`** überspringt nur das **Lesen**. Das neue Ergebnis ersetzt den Eintrag.
- **TTL 0** (oder negativ) schaltet `get` und `put` ab.
- **Größe je Eintrag:** `put` übergeht Ergebnisse mit mehr als `maxRowsPerEntry` Zeilen
  (`cache.max-rows-per-entry`, Standard 10 000). Sie werden bei jedem Aufruf neu berechnet.
- `clear()` leert alles, etwa nach einem ETL-Lauf.

Der Cache misst die TTL mit der **Systemuhr** (`Clock.systemUTC()`), nicht mit
`quasarDashboardClock`. Die TTL ist eine echte Zeitspanne: Auch bei gesetztem `fixed-now`, das die
fachliche Uhr anhält, laufen Einträge nach der eingestellten Zeit ab.

## 13.7 Metadaten-Speicher

### Schema

`metadata/schema.sql` (Ressource unter `src/main/resources/de/jentsch/quasardashboard/metadata/`) ist
portabel zwischen PostgreSQL und H2:

- **IDs** als `BIGINT GENERATED BY DEFAULT AS IDENTITY`. „By default“ statt „always“, damit
  Registrierungen und Migrationen feste IDs vergeben können.
- **JSON-Dokumente** (`params`, `query_context`, `position_json`, `json_metadata`) als `TEXT`
  ([BE-05](14-architekturentscheidungen.md#be-05-json-dokumente-als-text)).
- **Zeitstempel** als `TIMESTAMP` ohne Zeitzone, gefüllt mit UTC-Wandzeit.
- **Fremdschlüssel:** Spalten und Metriken hängen mit `ON DELETE CASCADE` am Dataset. `qd_chart`
  verweist ohne Cascade auf `qd_dataset`: Ein Dataset mit Charts lässt sich nicht versehentlich
  löschen. `qd_dashboard_chart.dashboard_id` kaskadiert, `chart_id` hat **keinen** Fremdschlüssel,
  weil `position_json` auf gelöschte Charts zeigen kann.
- **Indizes** auf den Fremdschlüsselspalten von Spalten, Metriken und `qd_dashboard_chart.chart_id`.
- Alles mit `IF NOT EXISTS`: Das Skript läuft bei jedem Start (`initialize-schema: always`) ohne
  Schaden. Spalten, die spätere Versionen ergänzt haben (`version`), stehen zusätzlich als
  `ALTER TABLE … ADD COLUMN IF NOT EXISTS` am Ende, damit auch ältere Datenbanken sie bekommen.

`MetadataSchemaInitializer` ist ein `InitializingBean` und führt das Skript mit
`ResourceDatabasePopulator` (UTF-8) aus, bevor die Repositories entstehen.

### `MetadataStore`

Gemeinsame Basis der Repositories: `JdbcClient` auf der primären `DataSource`, Dialekt, `JsonMapper`.

- **`insert(table, explicitId, columns, values)`**: Ohne ID wird die generierte per `KeyHolder`
  zurückgegeben. Mit ID wird danach die Identity-Sequenz fortgesetzt (`restartIdentity`:
  `MAX(id) + 1`, Syntax aus dem Dialekt). Sonst kollidierte der nächste automatische Insert mit der
  festen ID.
- **`page(spec, query, select, rowMapper)`**: zwei Statements, `COUNT(*)` und die Seite mit
  `LIMIT/OFFSET` ([13.8](#138-listen-mit-q)).
- **`readJson`/`writeJson`**: Text ↔ `JsonNode`; JSON-`null` wird zu SQL-`NULL`.

### Repositories

| Repository            | Besonderheit                                                                                                                                                                                                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DatasetRepository`   | `find` lädt Kopf, Spalten und Metriken in drei Statements und legt das Ergebnis in einen `ConcurrentHashMap`-Cache. `insert` entfernt nur die eigene ID aus dem Cache. Andere Änderungen am Schema erfordern `evictCache()`.                                                                                 |
| `ChartRepository`     | Lädt die `dashboards` einer Chart-Seite in **einem** Statement (`WHERE chart_id IN (…)`), nicht pro Chart. `findAll(ids)` liefert Charts in der Reihenfolge der IDs. `update(id, data, expectedVersion)` schreibt `version = version + 1` und liefert `false`, wenn die erwartete Version nicht mehr stimmt. |
| `DashboardRepository` | `charts` wird bei jedem Lesen aus `position_json` abgeleitet (`Positions.chartIds`). `insert`/`update` schreiben `qd_dashboard_chart` komplett neu (`replaceLinks`: `DELETE` + `INSERT` je Chart), `update` nur, wenn die Zeile geschrieben wurde. Versionen wie bei `ChartRepository`.                      |
| `DatabaseRepository`  | Nur Lesen und `insert`; keine Änderung über REST.                                                                                                                                                                                                                                                            |

## 13.8 Listen mit `?q=`

`list/ListQuery.parse` liest `q` als JSON (nicht Rison) und prüft `page` ≥ 0, `page_size` 1…100
(Standard 25), `order_direction` und die Filter-Operatoren `eq`, `neq`, `ct`, `sw`, `gt`, `lt`, `in`.

`list/ListSpec` ist eine **Whitelist** je Ressource: welche Felder filterbar und sortierbar sind und
welcher SQL-Ausdruck dahinter steht (z. B. `database` → `db.database_name`,
`column_count` → Unterabfrage). Unbekannte Felder ergeben 400. Die Semantik folgt dem Mock-Backend:

| Operator  | SQL                                                         | Hinweis                                      |
| --------- | ----------------------------------------------------------- | -------------------------------------------- |
| `eq`      | `expr = ?`                                                  | Wert in den Feldtyp umgewandelt, sonst `1=0` |
| `neq`     | `(expr IS NULL OR NOT (expr = ?))`                          | `NULL` zählt als „ungleich“                  |
| `ct`      | `LOWER(CAST(expr AS VARCHAR)) LIKE '%…%' ESCAPE '\'`        | Groß-/Kleinschreibung egal, `%`/`_` wörtlich |
| `sw`      | wie `ct`, nur `'…%'`                                        |                                              |
| `gt`/`lt` | Zahlen numerisch, sonst Textvergleich mit binärer Kollation |                                              |
| `in`      | `expr IN (?, ?, …)`                                         | leere Liste → `1=0`                          |

Sortiert wird nach `LOWER(expr)` für Text, immer mit `NULLS LAST` und der ID als zweitem Schlüssel.
Damit sind Seiten stabil, auch wenn viele Einträge denselben Titel haben. Die Standardreihenfolge
ist je Ressource festgelegt (Charts und Dashboards: `changed_on desc`, Datasets: `table_name asc`).

## 13.9 Schreibende Abläufe

**Transaktionen.** `ChartService` und `DashboardService` öffnen Transaktionen mit dem
`quasarDashboardTransactionTemplate`. Die Validierung (einschließlich Existenzprüfungen wie
„Dataset existiert“, „Slug frei“) läuft **vor** der Transaktion. Zwei gleichzeitige Requests mit
demselben neuen Slug bestehen deshalb beide die Prüfung, der zweite scheitert erst am
`UNIQUE`-Constraint. `DashboardService.writing` fängt die daraus entstehende
`DuplicateKeyException` ab, prüft den Slug erneut und meldet den Konflikt wie die Validierung mit
**409** `{"slug": ["Slug already exists."]}`. Die Transaktion ist zu diesem Zeitpunkt bereits
zurückgerollt. Hat die Ausnahme eine andere Ursache, wird sie unverändert weitergeworfen.

**Optimistisches Sperren.** `Versions.expected(body)` liest `version` aus dem Body (fehlend oder
`null` → keine Prüfung, keine Ganzzahl → 400). `ChartService.update`, `DashboardService.update` und
`updateFilters` vergleichen sie **vor** der Feldvalidierung mit der gelesenen Version
(`Versions.check`, 409). In der Transaktion schreibt das Repository mit
`UPDATE … SET …, version = version + 1 WHERE id = ? AND version = ?`. Hat ein anderer Request
dazwischen geschrieben, trifft das `UPDATE` keine Zeile; der Service wirft dann dasselbe 409
(`Versions.stale`) und die Transaktion rollt zurück. Ohne erwartete Version entfällt nur die
Bedingung, hochgezählt wird trotzdem. Auch Nebenwirkungen auf Dashboards (Chart anhängen, Chart
löschen) laufen über `update` und erhöhen deren Version. `changed_on` taugt nicht als Version, weil es
mit `fixed-now` für alle Änderungen gleich ist.

**Teil-Updates.** Für jedes Feld gilt: im Body vorhanden → neuer Wert (auch `null`), sonst der
bisherige. `json_metadata` wird **flach** zusammengeführt (`Positions.mergeMetadata`): Schlüssel aus
dem Body ersetzen gleichnamige vollständig, andere bleiben.

**`params.viz_type`** wird bei jedem Schreiben auf `viz_type` gesetzt (`ChartService.withVizType`),
damit beide nie auseinanderlaufen.

**Chart an Dashboards anhängen** (`dashboards` in `POST`/`PUT /chart/`, `Positions.appendChart`):

- Ist der Chart schon Teil des Dashboards, passiert nichts. `dashboards` wirkt nur **hinzufügend**.
- Die neue Kachel kommt **unter** alle bestehenden: `y = max(y + h)` über das Layout, `x = 0`.
- Größe nach Typ: `big_number` 3 × 4, sonst 6 × 8 Rasterzellen, Minimum 2 × 2.
- Die Item-ID ist `chart-<id>`, bei Kollision `chart-<id>-2`, `-3` …

**Chart löschen** entfernt in einer Transaktion jede Spur aus allen Dashboards: Kacheln und
Layout-Einträge (`Positions.removeChart`), Einträge in `timed_refresh_immune_slices` und in den
`excluded`-Listen der Filter-Scopes (`removeChartFromMetadata`). Danach Verknüpfungen und Chart.

**`PUT /dashboard/{id}/filters`** ersetzt nur `json_metadata.native_filter_configuration` nach einer
strukturellen Prüfung (`Positions.isFilterConfiguration`: je Filter `id`, `name` und `filterType` als
Text, `targets` als Array, `scope.excluded` als Array).

**Zeitstempel.** `changed_on` kommt aus `quasarDashboardClock`. Mit `fixed-now` tragen deshalb alle
Änderungen denselben Zeitstempel.

## 13.10 Zeit

- **Zeitbereiche:** `time/TimeRange` ist eine Zeile-für-Zeile-Portierung von
  `packages/mock-backend/src/shared/time-range.ts`. Intervalle sind halboffen `[since, until)`, alles
  in UTC. Einheiten unter einem Tag rechnen ab `now`, alle anderen ab `today` (Mitternacht UTC von
  `now`). Das Ergebnis sind `Instant`s.
- **Parameter:** Zeitgrenzen und Zeitwerte aus Filtern werden als **UTC-`LocalDateTime`** gebunden.
  Bei `TIMESTAMP`-Spalten vergleicht die Datenbank also UTC-Wandzeiten, unabhängig von JVM- und
  Session-Zeitzone.
- **Zeitraster:** `TimeGrain` kennt die Superset-Codes (`PT1S` … `P1Y`). Für 5/15/30 Minuten trägt das
  Enum die Bucket-Größe (`minuteBucket`), die Dialekte setzen sie unterschiedlich um
  ([13.11](#1311-dialekte)).
- **Metadaten:** `Timestamps` speichert UTC-Wandzeit und gibt ISO-8601 mit Millisekunden und `Z` aus,
  wie `Date.toISOString()` in JavaScript.

## 13.11 Dialekte

`sql/SqlDialects.forDataSource` ermittelt den Dialekt einmal je `DataSource`-Instanz und legt ihn in
einer `ConcurrentHashMap` ab. Die Verbindung holt es über `DataSourceUtils`, nimmt also an einer
laufenden Transaktion teil, statt eine zweite Verbindung zu öffnen. Gewählt wird der erste Dialekt
der geordneten Liste, dessen `supports(productName)` zutrifft.

| Baustein          | Standard (`SqlDialect`)                        | PostgreSQL                                                                                     | H2                                                                                           |
| ----------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Produktname       | –                                              | enthält `postgres`                                                                             | `H2`                                                                                         |
| `quote`           | `"name"`, `"` verdoppelt                       | Standard                                                                                       | Standard                                                                                     |
| `timeGrain`       | – (abstrakt)                                   | `date_trunc('unit', CAST(x AS TIMESTAMP))`; 5/15/30 min: `date_bin(…, TIMESTAMP '2000-01-01')` | `DATE_TRUNC('UNIT', …)`, Woche als `ISO_WEEK`; 5/15/30 min über `DATEDIFF`/`FLOOR`/`DATEADD` |
| `toDouble`        | `CAST(x AS DOUBLE PRECISION)`                  | Standard                                                                                       | Standard                                                                                     |
| `toText`          | `CAST(x AS VARCHAR)`                           | Standard                                                                                       | Standard                                                                                     |
| `binaryCollation` | unverändert                                    | `x COLLATE "C"`                                                                                | unverändert (H2 vergleicht standardmäßig binär)                                              |
| `ilike`           | `ILIKE`                                        | Standard                                                                                       | Standard                                                                                     |
| `limitOffset`     | ` LIMIT n OFFSET m`                            | Standard                                                                                       | Standard                                                                                     |
| `restartIdentity` | `ALTER TABLE t ALTER COLUMN id RESTART WITH n` | Standard                                                                                       | Standard                                                                                     |

Der Cast auf `TIMESTAMP` vor `date_trunc` ist bei PostgreSQL wichtig: `date_trunc` auf einem `DATE`
liefert `timestamptz` und damit eine Abhängigkeit von der Session-Zeitzone. Der Ursprung
`2000-01-01 00:00` für Minuten-Buckets liegt auf Mitternacht, die Buckets beginnen also immer zu
vollen 5, 15 oder 30 Minuten.

## 13.12 Spaltenwerte für Filter

`GET /dataset/{id}/column/{col}/values` (`DatasetService.columnValues`,
`QueryCompiler.columnValues`):

- `filters` (URL-kodiertes JSON-Array) wird über `QueryObject.parse` gelesen, indem der Service es in
  ein Objekt `{"columns": [], "filters": …}` verpackt. Damit gelten exakt die Regeln der Chart-Filter.
- `GROUP BY` statt `DISTINCT`, damit der Ausdruck mit binärer Kollation identisch in `SELECT` und
  Gruppierung steht. `NULL` wird ausgeschlossen, sortiert wird aufsteigend.
- `search` wird kleingeschrieben und als Teilstring gesucht:
  `LOWER(CAST(col AS VARCHAR)) LIKE '%…%' ESCAPE '\'`.
- `count` zählt die passenden Werte **vor** dem Limit in einer Unterabfrage (`qd_values`).
- `limit` 1…10 000, Standard 1000.
- Beide Anweisungen laufen über `QueryExecutor.client(dataSource)` und damit unter `query.timeout`.
  `DatasetService` bekommt den `QueryExecutor` dafür im Konstruktor. Vorher liefen Wertelisten ohne
  Zeitlimit; eine Werteliste auf einer großen Tabelle ohne Index konnte beliebig lange laufen
  (Test `columnValuesRunWithTheTimeLimitOfTheExecutor`, der das Zeitlimit an beiden Anweisungen prüft).

## 13.13 Zustand und Nebenläufigkeit

Services, Compiler, Executor und Controller sind zustandslos. Zustand gibt es an genau drei Stellen,
alle **pro Instanz** der Anwendung:

| Zustand                 | Struktur                        | Gültigkeit                       |
| ----------------------- | ------------------------------- | -------------------------------- |
| Dataset-Cache           | `ConcurrentHashMap`             | bis Neustart oder `evictCache()` |
| Ergebnis-Cache          | `LinkedHashMap`, `synchronized` | TTL / LRU                        |
| Dialekt je `DataSource` | `ConcurrentHashMap`             | Lebensdauer der `DataSource`     |

Mehrere Instanzen hinter einem Load Balancer funktionieren ohne Abstimmung, weil alle dauerhaften
Daten in der Datenbank liegen. Ändert eine Migration ein Dataset, müssen alle Instanzen neu starten
oder `evictCache()` aufrufen.

## 13.14 Feinheiten, die man kennen sollte

- **`JsonNodes` statt direkter Zugriffe.** Jackson 3 wirft bei `stringValue()` auf einem
  Nicht-Text-Knoten. `JsonNodes.string/integer/longValue/bool` liefern `Optional`s,
  `prop` unterscheidet „fehlt“ (`null`) von JSON-`null` (Knoten), `has` meldet beides als vorhanden.
- **`Sql` lässt `null`-Parameter zu.** Der kompakte Konstruktor kopiert per `new ArrayList<>(…)`, nicht
  `List.copyOf`, das `null` ablehnen würde.
- **`QueryResult` hat `@JsonInclude(ALWAYS)`**: `from_dttm`, `to_dttm` erscheinen auch als `null`,
  wie im Vertrag. Würde die Anwendung global `NON_NULL` setzen, blieben diese Felder trotzdem erhalten.
- **`BigInteger` in `normalize`** braucht zwei getrennte `return`-Anweisungen. Ein ternärer Ausdruck
  würde den `long`-Zweig zu `double` befördern.
- **Kein `@Transactional`** in der Bibliothek. Die Beans entstehen ohne Proxy, Transaktionen sind im
  Code sichtbar ([BE-15](14-architekturentscheidungen.md#be-15-explizite-transaktionen)).
- **Saved-Chart-Daten** (`GET /chart/{id}/data`) kopieren den gespeicherten `query_context`, setzen
  `datasource` auf `{"id": <datasource_id>, "type": "table"}`, `result_format` und (falls fehlend)
  `result_type: "full"` und laufen dann durch denselben `ChartDataService.run`. Für CSV ist der
  Dateiname der Chart-Name. Beim Speichern prüft `ChartService.validate` zusätzlich, dass
  `query_context.datasource.id` (falls vorhanden) zu `datasource_id` passt.
- **Abfragen je Request:** `ChartDataService.validate` lehnt mehr als `maxQueriesPerRequest` (100)
  `queries` mit 400 ab, zusammen mit den übrigen Umschlagfehlern.
