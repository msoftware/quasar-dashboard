# 10. Best Practices

Gesammelte Empfehlungen aus Entwicklung, Tests und Integration der Bibliothek. Jede Empfehlung nennt
ihren Grund, damit du abwägen kannst, wann sie für dich gilt.

## 10.1 Sicherheit

> **Best Practice:** Ein lesender Datenbankbenutzer nur für die freigegebenen Tabellen ist die
> wichtigste Schutzmaßnahme. Alles andere baut darauf auf.

- **Lesender Analysebenutzer mit Whitelist.** `GRANT SELECT` nur auf die Tabellen und Views der
  Datasets, `default_transaction_read_only = on`, `statement_timeout`. Grund: Gespeicherte Metriken
  sind SQL. Ein Fehler beim Registrieren kann dann weder Daten ändern noch fremde Tabellen lesen.
- **Metrik-Ausdrücke wie Code reviewen.** Nur Aggregatausdrücke über Spalten des Datasets
  (`SUM(amount)`, `COUNT(DISTINCT customer_id)`, `SUM(profit) / NULLIF(SUM(revenue), 0)`), keine
  Unterabfragen auf andere Tabellen. Sie landen ungeprüft im SQL.
- **Die ganze API absichern,** nicht einzelne Pfade. `securityMatcher("/api/v1/**")` mit
  `anyRequest()` als letzter Regel. Leser brauchen `POST /chart/data`.
- **Konkrete CORS-Origins,** keine Platzhalter. Besser noch: gleicher Origin über einen Reverse
  Proxy, dann entfällt CORS ganz.
- **Zeilen- und Dataset-Rechte über die Datenbank lösen,** wo es geht: Views mit eingeschränkten
  Zeilen als Dataset, getrennte logische Datenbanken mit eigenen Benutzern. Ein Filter vor der API
  ([Kapitel 8.4](08-erweitern.md#84-zugriffsregeln-je-dataset)) ergänzt das für Rechte je Nutzer.
- **SQL-Logging bewusst einsetzen.** `DEBUG` auf `QueryExecutor` schreibt Filterwerte ins Log,
  möglicherweise personenbezogene Daten. Das Feld `query` im Ergebnis zeigt Tabellen- und
  Spaltennamen. Das ist gewollt (Query-Tab im Frontend), sollte aber bekannt sein.

## 10.2 Datenmodell und Datasets

- **Eine Zeile je Ereignis, breite Tabellen oder Views.** Die Engine fragt genau eine Tabelle je
  Dataset ab, ohne Joins. Verknüpfte Daten stellst du als View bereit (Bestellzeile + Kunde + Produkt)
  und registrierst die View als Dataset.
- **Zeit in UTC speichern.** Am einfachsten als `timestamp` mit UTC-Wandzeit. Bei `timestamptz` muss
  die Session in UTC laufen. Grund: Zeitraster und Filtergrenzen rechnet die Bibliothek in UTC, das
  Frontend zeigt Zeiten ebenfalls in UTC.
- **`main_dttm_col` immer setzen,** wenn das Dataset einen Zeitbezug hat. Sonst wirken Zeitbereiche von
  Charts und nativen Filtern nicht (sie landen in `rejected_filters`).
- **Spaltennamen in snake_case, klein geschrieben.** Die Engine quotet Namen. Kleine Namen ohne
  Sonderzeichen passen in PostgreSQL und H2 zu ungequoteten Metrik-Ausdrücken.
- **`groupby: false` für Kennungen** mit sehr vielen Werten (`order_id`, `customer_id`). Filterbar
  bleiben sie. Grund: Gruppieren nach einer ID erzeugt so viele Zeilen wie die Tabelle.
- **Null-sichere, sprechende Metriken:** `NULLIF` bei Quotienten, `verbose_name` für die Oberfläche,
  `d3format` passend zur Einheit (`€,.2f`, `.1%`, `,d`).
- **Feste IDs, nie wiederverwenden.** Charts referenzieren Datasets per ID, Dashboards Charts per ID.
  Ein entferntes Dataset bekommt keine Nachfolger-ID.
- **Dataset-Definitionen versionieren** (Migrationen oder Code), nicht von Hand in Produktion ändern.

## 10.3 Performance

- **Index auf der Zeitspalte** und auf häufig gefilterten Spalten. Fast jede Abfrage hat einen
  Zeitbereich. Bei sehr großen Tabellen hilft Partitionierung nach Zeit.
- **Voraggregieren** statt Rohdaten abfragen: Eine materialisierte View mit Tageswerten als eigenes
  Dataset beschleunigt Dashboards um Größenordnungen. Rohdaten bleiben für Detailansichten.
- **Eigener Connection-Pool für Analysen.** Teure Abfragen blockieren so nicht die Anwendung.
  `maximum-pool-size` begrenzt die Parallelität und schützt die Datenbank.
- **Cache-TTL nach Datenaktualität wählen.** Daten, die nächtlich geladen werden, vertragen eine TTL
  von Minuten bis Stunden; am Ende des Ladelaufs `ResultCache.clear()` aufrufen. Der Refresh im
  Frontend (`force`) umgeht den Cache ohnehin.
- **`row_limit` und `series_limit` nutzen.** Tabellen mit Paginierung, Zeitreihen mit Top-N-Serien.
  Mehr als ein paar tausend Punkte stellt ohnehin kein Chart sinnvoll dar.
- **Textsortierung auf PostgreSQL:** Gruppierte Textspalten werden mit `COLLATE "C"` sortiert. Bei sehr
  großen Tabellen kann ein Index mit dieser Kollation helfen
  (`CREATE INDEX ON shop.orders (region COLLATE "C")`). Prüfe das mit `EXPLAIN`.
- **Langsame Abfragen finden:** SQL per `DEBUG`-Log oder `result_type: "query"` holen und mit
  `EXPLAIN ANALYZE` in der Datenbank untersuchen.

## 10.4 Betrieb

- **Schema per Migration** (`initialize-schema: never`). Schema-Änderungen neuer Versionen stehen im
  CHANGELOG.
- **`qd_*` sichern.** Dashboards und Charts sind Arbeit der Nutzer und gehören ins Backup der
  Anwendungsdatenbank.
- **Mehrere Instanzen** sind unproblematisch. Caches sind pro Instanz und laufen über TTL bzw. Neustart
  aus.
- **JVM in UTC** (`-Duser.timezone=UTC`) oder Analyse-Sessions in UTC. Die Bibliothek ist zeitzonenfest
  gebaut, Datenbank-Sessions sind es nicht automatisch.
- **`fixed-now` nur für Demo und Tests.** In Produktion setzt es auch `changed_on` aller Speichervorgänge
  auf den festen Zeitpunkt.
- **Updates:** CHANGELOG lesen, Schema-Migrationen übernehmen, die Integrationstests der Anwendung
  laufen lassen.

## 10.5 Die API aus eigenen Clients nutzen

- **Dashboards per Slug verlinken** (`/dashboard/sales-overview`): Slugs sind sprechend und stabil
  über Umgebungen. Slugs nur aus Ziffern vermeiden.
- **Gespeicherte Abfragen wiederverwenden:** `GET /chart/{id}/data?format=csv` liefert den Export eines
  Charts ohne eigenes `QueryContext`.
- **Teil-Updates:** `PUT` ändert nur gesendete Felder. `json_metadata` wird flach zusammengeführt,
  `position_json` immer vollständig ersetzt.
- **Fehler maschinell auswerten:** Bei 422 steht der Grund in `errors[0].error_type`, die betroffene
  Spalte oder Metrik in `extra`.
- **SQL prüfen ohne Ausführung:** `result_type: "query"`.
