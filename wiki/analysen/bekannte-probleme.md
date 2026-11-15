---
typ: analyse
quellen:
  - packages/dashboard/src/utils/native-filters.ts
  - packages/dashboard/src/components/filters/FilterConfigDialog.vue
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/autoconfigure/QuasarDashboardAutoConfiguration.java
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/service/DashboardService.java
  - packages/mock-backend/src/engine/aggregate.ts
  - packages/mock-backend/src/engine/filters.ts
  - docs/integration-bestehende-anwendung.md (10.4, 11, 12, 14)
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/service/DatasetService.java
  - packages/dashboard/src/components/dashboard/QdDashboardList.vue
  - packages/dashboard/src/components/explore/QdChartList.vue
  - backend/examples/plain-spring-host/src/main/java/com/example/app/bi/LowerCaseH2Database.java
  - backend/examples/plain-spring-host/src/test/java/com/example/app/RestartOnH2Test.java
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/query/QueryExecutor.java
aktualisiert: 2026-11-15
tags: [pflege, fehler, backend]
---

# Bekannte Probleme

Fehler und Schwächen, die bei der Arbeit gefunden wurden, mit Stand und Beleg. Erledigte Einträge
bleiben als Wissen stehen: Sie erklären, warum der Code so aussieht, wie er aussieht.

## Offen

_Keine._

## Erledigt

### P-06 Liquibase scheiterte auf einer wiederverwendeten H2-Datenbank mit `DATABASE_TO_LOWER`

- **Wo:** Hosts, die die `qd_*`-Tabellen mit Liquibase verwalten und H2 mit
  `DATABASE_TO_LOWER=TRUE` nutzen, etwa
  [plain-spring-host](../entitaeten/plain-spring-host.md) (Liquibase 4.31.1, H2 2.3.232).
- **Was:** Beim zweiten Start auf derselben H2-Datenbank scheiterte Liquibase mit
  `Table "databasechangelog" already exists`. Aufgetreten am 2026-11-15, als zwei Testklassen im
  selben Prozess dieselbe In-Memory-Datenbank nutzten (Gespräch).
- **Ursache:** Liquibases Klasse `H2Database` setzt fest voraus, dass H2 Namen ohne
  Anführungszeichen groß speichert (`unquotedObjectsAreUppercased = true` im Konstruktor), und
  schreibt auch Schema- und Katalognamen groß. Mit `DATABASE_TO_LOWER`, das die Bibliothek auf H2
  verlangt, stehen die Namen klein in der Datenbank. Liquibase sucht `PUBLIC.DATABASECHANGELOG`,
  findet `public.databasechangelog` nicht und will die Tabelle neu anlegen. Die Einstellungen
  `CASE_INSENSITIVE_IDENTIFIERS=TRUE` und `MODE=PostgreSQL` an der JDBC-URL ändern daran nichts
  (ausprobiert am 2026-11-15).
- **Behoben am 2026-11-15** im Beispiel, nicht in der Bibliothek, die Liquibase nicht kennt:
  [LowerCaseH2Database](../../backend/examples/plain-spring-host/src/main/java/com/example/app/bi/LowerCaseH2Database.java)
  erbt von `H2Database` und fragt den JDBC-Treiber, wie die Datenbank Namen speichert
  (`DatabaseMetaData.storesLowerCaseIdentifiers()`). Liquibase findet die Klasse über
  `META-INF/services/liquibase.database.Database`.
- **Stolperstein:** Liquibase nimmt je Datenbanktyp nur die Implementierung mit der höchsten
  Priorität. Eine Klasse, die sich nur für URLs mit der Einstellung zuständig erklärt, verdrängt
  `H2Database` trotzdem ganz; H2 gilt dann als nicht unterstützte Datenbank. Die Klasse übernimmt
  deshalb jede H2-Verbindung und verhält sich ohne die Einstellung wie das Original.
- **Tests:** `RestartOnH2Test` (Neustart auf derselben Datenbank, H2 ohne die Einstellung, Wahl der
  Klasse). Ohne den Eintrag unter `META-INF/services` scheitert der Neustart-Test wieder.
- Auf PostgreSQL trat der Fehler nie auf (`RestartOnPostgresTest`).

### P-07 Zeitlimit `query.timeout` galt nicht für die Wertelisten der Filter

- **Wo:** `DatasetService`, `GET /dataset/{id}/column/{column}/values`
  ([Datei](../../backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/service/DatasetService.java)).
- **Was:** Die Werteliste und ihre Zählung liefen über einen eigenen `JdbcClient`, nicht über den
  `QueryExecutor`. `Statement.setQueryTimeout` aus `quasar-dashboard.query.timeout` wurde dort
  nicht gesetzt. Die Handbücher beschrieben das Limit als „je SQL-Anweisung“ und nannten in der
  Statustabelle 504 auch für diesen Endpunkt
  ([Kap. 5.10](../../docs/backend-handbuch/05-rest-api.md)).
- **Auswirkung:** gering bis mittel. Eine Werteliste auf einer großen Tabelle ohne Index konnte
  beliebig lange laufen.
- **Gefunden:** beim Schreiben der Integrationsanleitung (Gespräch, 2026-11-14).
- **Behoben am 2026-11-15:** `QueryExecutor.client(dataSource)` liefert den `JdbcClient` mit
  Zeitlimit; `execute` und `DatasetService.columnValues` nutzen ihn. `DatasetService` bekommt den
  `QueryExecutor` als neues viertes Konstruktor-Argument. Hosts, die von Hand verdrahten, sehen das
  als Compile-Fehler.
- **Tests** in `QueryLimitsApiTest`: `columnValuesRunWithTheTimeLimitOfTheExecutor` zeichnet
  `setQueryTimeout` an den beiden Anweisungen auf und scheitert mit dem alten Code (Gegenprobe am
  2026-11-15). `cancelsColumnValuesThatExceedTheTimeout` prüft über HTTP 504
  `BACKEND_TIMEOUT_ERROR`.
- **Lehre aus der Gegenprobe:** Der HTTP-Test allein bestand auch mit dem alten Code. Auf H2 gilt
  ein Zeitlimit, das irgendeine Anweisung gesetzt hat, für die ganze Verbindung weiter; eine
  Werteliste auf einer Verbindung aus dem Pool, über die vorher eine Chart-Abfrage lief, wurde
  deshalb schon immer abgebrochen. Auf H2 war die Lücke also teilweise verdeckt, auf PostgreSQL
  (Limit je Anweisung) bestand sie voll. **Offen:** Das Verhalten von PostgreSQL ist hier aus dem
  JDBC-Vertrag geschlossen, nicht eigens gemessen.
- Ein `statement_timeout` an der Datenbankrolle bleibt als zweite Sicherung sinnvoll
  ([Anleitung, 12](../../docs/integration-bestehende-anwendung.md)).

### P-08 Listen der Bibliothek hatten keinen Leser-Modus

- **Wo:** `QdDashboardList`, `QdChartList` (`packages/dashboard/src/components`).
- **Was:** Beide Komponenten hatten nur die Eigenschaft `pageSize`. Die Schaltflächen zum Anlegen,
  Bearbeiten, Duplizieren und Löschen ließen sich nicht ausblenden. `QdDashboard` hatte dagegen
  schon `:editable`.
- **Auswirkung:** gering. Ein Host mit Leser-Rolle konnte die Listen Lesern nicht anbieten; Klicks
  endeten mit 403 vom Backend.
- **Behoben am 2026-11-15:** Eigenschaft `readonly` an beiden Listen.

  | Liste             | Entfällt mit `readonly`                                                       | Bleibt                                                     |
  | ----------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------- |
  | `QdDashboardList` | „Neues Dashboard“, Bearbeiten, Duplizieren, Veröffentlichen, Löschen          | Öffnen, Suche, Filter, Sortierung, Ansicht, Slot `actions` |
  | `QdChartList`     | „Neuer Chart“, Bearbeiten, Duplizieren, Löschen; der Name ist Text statt Link | CSV-Export, Suche, Filter, Sortierung, Slot `row-actions`  |

  Der Leerzustand bietet dann kein Anlegen an. Die Eigenschaft blendet nur Bedienelemente aus; die
  Rechte setzt das Backend durch. Vier Browser-Tests in `lists.browser.test.ts` (Block „read-only
  lists“); mit an zwei Stellen abgeschaltetem `readonly` scheitern zwei davon (Gegenprobe am
  2026-11-15).

- Das Beispiel [plain-spring-host](../entitaeten/plain-spring-host.md) behält für Leser seine eigene
  Seite `ReportsPage.vue`, weil sie nur veröffentlichte Dashboards zeigt. `readonly` ist dort nicht
  im Einsatz ([Anleitung, 10.4](../../docs/integration-bestehende-anwendung.md)).

### P-05 Kaskadierender Filter mit Elternfilter aus einem anderen Dataset zeigte keine Werte

- **Wo:** `packages/dashboard/src/utils/native-filters.ts` (`cascadeFilters`),
  `components/filters/FilterConfigDialog.vue` (`parentOptions`),
  `components/filters/NativeFilterControl.vue` (`loadOptions`).
- **Was:** Der Dialog bot **jeden** `filter_select` des Dashboards als Elternfilter an, auch einen
  auf einem anderen Dataset. `cascadeFilters()` schickte die Auswahl der Elternfilter an
  `GET /dataset/{id}/column/{col}/values` und entfernte dabei `isExtra`. Kennt das Dataset des
  Kindfilters die Spalte des Elternfilters nicht, antwortete das Backend mit 422
  (`Unknown column "…" (filters)`). `loadOptions` fing den Fehler ab und zeigte eine **leere**
  Werteliste, ohne Hinweis. Dasselbe galt für das Vorauswählen mit `defaultToFirstItem`
  (`stores/dashboard-view.ts`).
- **Beleg:** Probe gegen die Referenz-Engine am 2026-10-21 (Dataset `sales`, Filter auf `device` aus
  `web_traffic`): ohne `isExtra` „Unknown column "device" (filters)“, mit `isExtra` 15 Länder und
  `rejected_filters: [{"column":"device","reason":"not_in_datasource"}]`.
- **Auswirkung:** mittel bis gering; nur bei Kaskaden über Datasets hinweg, dann aber eine stumm
  leere Auswahl.
- **Behoben:** Commit `ba98cac`, rein im Frontend (Weg 1, keine Vertragsänderung). Neue Funktion
  `canCascadeFrom(parent, child, childDataset)`: ein anderer Auswahlfilter, dessen Spalte im Dataset
  des Kindfilters existiert; solange dieses Dataset nicht geladen ist, nur Elternfilter auf demselben
  Dataset. Der Dialog bietet nur solche Elternfilter an und entfernt beim Speichern unbrauchbare.
  `cascadeFilters()` überspringt sie zusätzlich bei älteren Konfigurationen, sobald das Dataset des
  Kindfilters bekannt ist. Unit-Test „offers only parents whose column exists in the child dataset
  (P-05)“; Kapitel 9 des Entwicklerhandbuchs beschreibt die Regel.
- **Verworfen:** `isExtra` in `cascadeFilters()` behalten. Das hätte eine Änderung des Java-Backends
  verlangt, das `isExtra` beim Werte-Endpunkt nicht beachtet.

### P-04 Series-Limit: Gleichstand im Rang wurde unterschiedlich aufgelöst

- **Wo:** Referenz `packages/mock-backend/src/engine/aggregate.ts` (Schritt 5) gegenüber Java
  `QueryCompiler` (Unterabfrage `qd_top`).
- **Was:** Hatten zwei Serien denselben Rangwert, behielt Java die mit dem kleineren Serienwert
  (`ORDER BY <rang> DESC NULLS LAST, 1 ASC NULLS LAST`). Die Referenz verglich dagegen den
  **JSON-Text** der Serienwerte (`compareValues(a.key, b.key)` mit `key = JSON.stringify([...])`),
  also Strings nach Codepoints.
- **Beleg:** Versuch mit der Referenz-Engine am 2026-10-21, `series_limit: 1`, gleicher `COUNT` je
  Serie:

  | Serienwerte          | Referenz behielt                  | Java behält |
  | -------------------- | --------------------------------- | ----------- |
  | Zahlen `9` und `10`  | `10`, weil `"[10]" < "[9]"`       | `9`         |
  | Texte `"A"`, `"A B"` | `"A B"`, weil Leerzeichen `<` `"` | `"A"`       |

  Bei Texten ohne solche Präfixfälle stimmten beide überein.

- **Auswirkung:** gering, nur bei exakt gleichem Rang an der Grenze des Limits. Die
  [Orakel-Tests](../konzepte/orakel-tests.md) enthielten keinen solchen Fall.
  [Backend-Handbuch 6.8](../../docs/backend-handbuch/06-query-engine.md) beschreibt das
  Java-Verhalten („bei Gleichstand gewinnt der kleinere Serienwert“).
- **Behoben:** Commit `ca4446d`. Die Referenz vergleicht die Serienwerte elementweise mit
  `compareNullable` (Werte statt Text, `NULL` zuletzt). Von 208 probeweise geprüften
  Series-Limit-Abfragen auf den Beispieldaten änderten sich 6, alle mit Zahlen als Serienwerten; die
  85 bestehenden Orakel-Fälle blieben gleich. Ein neuer Orakel-Fall und ein Unit-Test im Mock-Backend
  halten die Regel fest; ADR-008 und Kapitel 11 nennen sie.

### P-01 `JsonMapper`-Ersatz der Auto-Konfiguration startete nicht

- **Wo:** `QuasarDashboardAutoConfiguration`, Bean `quasarDashboardJsonMapper`
  ([Datei](../../backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/autoconfigure/QuasarDashboardAutoConfiguration.java)).
- **Was:** Die Bean fragte per `ObjectProvider<JsonMapper>` nach dem `JsonMapper` der Anwendung und
  wollte sonst einen eigenen bauen. Hat die Anwendung keinen (keine Jackson-Auto-Konfiguration),
  fand der Provider nur die Bean selbst. Der Kontextstart scheiterte mit „Requested bean is
  currently in creation“.
- **Auswirkung:** gering, Spring Boot bringt Jackson normalerweise mit. Der vorgesehene Ersatz griff
  aber nie.
- **Gefunden:** 2026-10-21 beim Ausbau der Tests (Gespräch; Commit `3cdddde` enthält deshalb keinen
  Test dafür).
- **Behoben:** Commit `409349c`. Zwei Bean-Methoden mit demselben Bean-Namen: eine mit
  `@ConditionalOnBean(JsonMapper.class)` übernimmt den `JsonMapper` der Anwendung, eine mit
  `@ConditionalOnMissingBean(JsonMapper.class)` baut einen eigenen. Eine eigene Bean
  `quasarDashboardJsonMapper` der Anwendung hat weiter Vorrang. `AutoConfigurationTest` prüft alle
  drei Fälle.

### P-02 Cache lief mit `fixed-now` nie ab

Der Ergebnis-Cache nutzte die fachliche Uhr. Mit `quasar-dashboard.fixed-now` stand sie still,
Einträge verschwanden nur über die LRU-Grenze. Behoben in `d57b631`: der Cache misst die TTL mit
`Clock.systemUTC()`. Siehe [Ergebnis-Cache](../konzepte/ergebnis-cache.md).

### P-03 Gleichzeitiger Slug-Konflikt ergab 500 statt 409

Die Slug-Prüfung läuft vor der Transaktion. Zwei gleichzeitige Anfragen mit demselben neuen Slug
bestanden beide, die zweite scheiterte am `UNIQUE`-Constraint mit 500. Behoben in `d57b631`:
`DashboardService.writing` fängt die `DuplicateKeyException`, prüft den Slug erneut und meldet 409.
Andere doppelte Schlüssel bleiben 500 (Test `DashboardSlugRaceTest`).

## Siehe auch

- [Widersprüche](widersprueche.md)
- [Spring-Boot-Backend](../entitaeten/spring-boot-backend.md)
- [plain-spring-host](../entitaeten/plain-spring-host.md)
