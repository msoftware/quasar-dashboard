# 14. Architekturentscheidungen

Dieses Kapitel hält die Entscheidungen fest, die die Form des Backends bestimmen. Jede Entscheidung
nennt den Kontext, die gewählte Lösung, die verworfenen Alternativen und die Folgen. Wer eine davon
ändern möchte, sollte die Konsequenzen kennen und die Entscheidung hier fortschreiben.

Die Kurzfassung für das ganze Projekt steht als
[ADR-026](../DECISIONS.md#adr-026-spring-boot-backend-library) in `docs/DECISIONS.md`. Wie die
Entscheidungen im Code umgesetzt sind, beschreibt [Kapitel 13](13-implementierungsdetails.md).

**Format:** _Status_ ist „gilt“, solange nichts anderes vermerkt ist. Wird eine Entscheidung ersetzt,
bleibt der Eintrag stehen und verweist auf den Nachfolger.

## Übersicht

| Nr.                                                                           | Entscheidung                                                  |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------- |
| [BE-01](#be-01-bibliothek-mit-auto-konfiguration-statt-eigenständigem-server) | Bibliothek mit Auto-Konfiguration statt eigenständigem Server |
| [BE-02](#be-02-das-mock-backend-ist-die-spezifikation)                        | Das Mock-Backend ist die Spezifikation                        |
| [BE-03](#be-03-abfragen-als-sql-statt-im-speicher)                            | Abfragen als SQL statt im Speicher                            |
| [BE-04](#be-04-jdbcclient-statt-jpa)                                          | `JdbcClient` statt JPA                                        |
| [BE-05](#be-05-json-dokumente-als-text)                                       | JSON-Dokumente als Text                                       |
| [BE-06](#be-06-requests-als-jsonnode-statt-dto-binding)                       | Requests als `JsonNode` statt DTO-Binding                     |
| [BE-07](#be-07-schmale-dialekt-schnittstelle-statt-sql-bibliothek)            | Schmale Dialekt-Schnittstelle statt SQL-Bibliothek            |
| [BE-08](#be-08-binäre-sortierung-von-text)                                    | Binäre Sortierung von Text                                    |
| [BE-09](#be-09-gleichstände-über-die-gruppenschlüssel-auflösen)               | Gleichstände über die Gruppenschlüssel auflösen               |
| [BE-10](#be-10-gespeicherte-metriken-sind-sql-der-zieldatenbank)              | Gespeicherte Metriken sind SQL der Zieldatenbank              |
| [BE-11](#be-11-zeit-als-utc-wandzeit-und-epoch-millisekunden)                 | Zeit als UTC-Wandzeit und Epoch-Millisekunden                 |
| [BE-12](#be-12-zahlen-auf-15-signifikante-stellen-runden)                     | Zahlen auf 15 signifikante Stellen runden                     |
| [BE-13](#be-13-eigener-ergebnis-cache)                                        | Eigener Ergebnis-Cache                                        |
| [BE-14](#be-14-keine-sicherheitsschicht-in-der-bibliothek)                    | Keine Sicherheitsschicht in der Bibliothek                    |
| [BE-15](#be-15-explizite-transaktionen)                                       | Explizite Transaktionen                                       |
| [BE-16](#be-16-datasets-nur-über-code-oder-migrationen)                       | Datasets nur über Code oder Migrationen                       |
| [BE-17](#be-17-fehlerformat-und-fehlerbehandlung-nur-für-eigene-controller)   | Fehlerformat und Fehlerbehandlung nur für eigene Controller   |
| [BE-18](#be-18-dashboard-verknüpfungen-als-abgeleitete-tabelle)               | Dashboard-Verknüpfungen als abgeleitete Tabelle               |
| [BE-19](#be-19-tests-gegen-h2-und-ein-eingebettetes-postgresql)               | Tests gegen H2 und ein eingebettetes PostgreSQL               |
| [BE-20](#be-20-strenger-build)                                                | Strenger Build                                                |
| [BE-21](#be-21-beispielanwendung-als-eigener-build)                           | Beispielanwendung als eigener Build                           |
| [BE-22](#be-22-dev-proxy-statt-cors-in-der-entwicklung)                       | Dev-Proxy statt CORS in der Entwicklung                       |
| [BE-23](#be-23-optimistisches-sperren-mit-versionsspalte)                     | Optimistisches Sperren mit Versionsspalte                     |
| [BE-24](#be-24-harte-grenzen-für-abfragen)                                    | Harte Grenzen für Abfragen                                    |
| [BE-25](#be-25-datenbankfehler-nur-mit-referenz)                              | Datenbankfehler nur mit Referenz                              |

---

## BE-01 Bibliothek mit Auto-Konfiguration statt eigenständigem Server

**Kontext.** Teams, die das Frontend einsetzen, haben meist schon ein Spring-Boot-Backend mit eigener
Authentifizierung, Datenbank und Betriebsumgebung. Ein weiterer Server wäre ein zusätzlicher Dienst
mit eigener Anmeldung, eigenem Deployment und eigener Überwachung.

**Entscheidung.** Das Backend ist eine Bibliothek. Eine Abhängigkeit genügt, die Auto-Konfiguration
registriert Controller, Repositories und Engine in der bestehenden Anwendung. Der Demo-Server ist nur
eine minimale Host-Anwendung für Entwicklung und Ausprobieren.

**Alternativen.** Eigenständiger Server (Docker-Image): einfacher zu starten, aber getrennte
Sicherheit und Datenhaltung. Nur eine Spezifikation ohne Implementierung: jedes Team baut die Engine
selbst.

**Konsequenzen.** Die Bibliothek muss sich defensiv verhalten: Bean-Namen mit Präfix, keine globale
Fehlerbehandlung, kein Component Scanning, eigene Beans der Anwendung haben Vorrang. Die Anwendung
bestimmt Sicherheit, Datenquellen und Schema-Verwaltung ([BE-14](#be-14-keine-sicherheitsschicht-in-der-bibliothek)).

## BE-02 Das Mock-Backend ist die Spezifikation

**Kontext.** Der REST-Vertrag hat viele semantische Details: Reihenfolge der Verarbeitung,
Typumwandlung von Filterwerten, Zeitbereichs-Grammatik, Top-N-Serien, Rundung. Eine Prosa-Spezifikation
würde davon abweichen, sobald sich eine der Implementierungen ändert.

**Entscheidung.** Die Query-Engine des Mock-Backends (`packages/mock-backend`) ist die Referenz. Ein
Exportskript führt 86 Abfragen damit aus und speichert Abfrage und Ergebnis. Die Java-Tests schicken
dieselben Abfragen an das Backend und vergleichen Zeile für Zeile, auf H2 und PostgreSQL. Auch die
Beispieldaten stammen aus diesem Export.

**Alternativen.** Handgeschriebene erwartete Werte: aufwendig und fehleranfällig. Gemeinsame
Implementierung (z. B. die Engine in JavaScript auf der JVM): bindet das Backend an eine
In-Memory-Auswertung ([BE-03](#be-03-abfragen-als-sql-statt-im-speicher)).

**Konsequenzen.** Verhaltensänderungen beginnen im Mock-Backend. Die Orakel-Fälle müssen dabei
eindeutig vergleichbar sein: Das Exportskript markiert Ergebnisse mit Gleichstand als `unordered` und
bricht ab, wenn Limit oder Offset eine Gruppe gleichwertiger Zeilen zerschneiden würde
([BE-09](#be-09-gleichstände-über-die-gruppenschlüssel-auflösen)).

## BE-03 Abfragen als SQL statt im Speicher

**Kontext.** Das Mock-Backend lädt alle Zeilen und aggregiert in JavaScript. Echte Fakten-Tabellen
haben Millionen Zeilen.

**Entscheidung.** Jedes `QueryObject` wird in **ein** parametrisiertes SQL-Statement übersetzt, das
die Datenbank vollständig ausführt: Filter, Zeitraster, Gruppierung, Top-N-Serien, Sortierung, Limit.
Nur die Ergebniszeilen kommen in die JVM.

**Alternativen.** Daten laden und in Java aggregieren: einfach, aber nicht skalierbar. Ein generisches
SQL-Framework mit eigener Abfragesprache: mehr Abhängigkeiten, ohne die Semantik der Referenz
genauer zu treffen.

**Konsequenzen.** Die Semantik der Referenz muss in SQL nachgebaut werden, mit Folgen für Sortierung
([BE-08](#be-08-binäre-sortierung-von-text)), Gleichstände ([BE-09](#be-09-gleichstände-über-die-gruppenschlüssel-auflösen))
und Zahlen ([BE-12](#be-12-zahlen-auf-15-signifikante-stellen-runden)). Datenbankunterschiede kapselt
der Dialekt ([BE-07](#be-07-schmale-dialekt-schnittstelle-statt-sql-bibliothek)). Bezeichner kommen nur
aus den Metadaten, Werte nur als Parameter. Damit ist SQL-Injection über die API ausgeschlossen.

## BE-04 `JdbcClient` statt JPA

**Kontext.** Die Metadaten sind wenige, einfache Tabellen mit JSON-Dokumenten. Die Analyseabfragen
entstehen dynamisch.

**Entscheidung.** Alle Zugriffe laufen über Spring `JdbcClient` mit handgeschriebenem SQL. Ressourcen
sind Java-Records.

**Alternativen.** JPA/Hibernate: würde Entities, einen `EntityManagerFactory` und eventuell Konflikte
mit der JPA-Konfiguration der Anwendung mitbringen (Persistence Unit, Scanning, DDL-Generierung).
Spring Data JDBC: passt schlecht zu den abgeleiteten Feldern (`dashboards`, `charts`) und den
Listenabfragen mit Whitelist.

**Konsequenzen.** Keine Abhängigkeit zu JPA, keine Wechselwirkung mit der Persistenzschicht der
Anwendung. Das SQL ist sichtbar und portabel gehalten. Neue Felder erfordern Anpassungen an
`SELECT`, `insert`, `update` und Row-Mapper von Hand ([7.5](07-architektur-und-code.md#75-wo-ändere-ich-was)).

## BE-05 JSON-Dokumente als Text

**Kontext.** `params`, `query_context`, `position_json` und `json_metadata` sind freie
JSON-Dokumente, die das Frontend besitzt. Das Backend liest nur wenige Felder daraus.

**Entscheidung.** Die Dokumente werden als `TEXT` gespeichert und in der API als JSON-Objekte
ausgeliefert. Das Backend wertet sie nur über `JsonNode` aus.

**Alternativen.** `jsonb` (PostgreSQL) bzw. `JSON` (H2): nicht portabel, unterschiedliche
JDBC-Behandlung. Normalisierte Tabellen für Layout und Filter: koppelt das Schema an interne
Strukturen des Frontends.

**Konsequenzen.** Ein Schema für alle Datenbanken. Abfragen in die Dokumente hinein (etwa „alle
Charts mit `viz_type` X in `params`“) sind per SQL nicht effizient möglich. Was das Backend braucht,
steht deshalb zusätzlich in eigenen Spalten (`viz_type`) oder abgeleiteten Tabellen
([BE-18](#be-18-dashboard-verknüpfungen-als-abgeleitete-tabelle)).

## BE-06 Requests als `JsonNode` statt DTO-Binding

**Kontext.** Der Vertrag verlangt Teil-Updates („nur gesendete Felder ändern“, auch `null` setzen),
Feldfehler im Superset-Format für alle Felder auf einmal und das unveränderte Durchreichen freier
JSON-Dokumente.

**Entscheidung.** Controller nehmen den Body als `String`, die Services arbeiten auf `JsonNode`.
`JsonNodes` unterscheidet „fehlt“ von „ist `null`“ und liefert typsichere `Optional`s.

**Alternativen.** DTOs mit Bean Validation: können „fehlt“ und „`null`“ nicht unterscheiden, liefern
Spring-eigene Fehlerformate und brauchen für die freien Dokumente ohnehin `JsonNode`-Felder.

**Konsequenzen.** Validierung steht als Code in den Services und ist dort vollständig lesbar.
Fehlermeldungen und Statuscodes entsprechen der Referenz, auch bei ungültigem JSON und falschem
`Content-Type`. Dafür fehlt die automatische OpenAPI-Beschreibung aus DTOs.

## BE-07 Schmale Dialekt-Schnittstelle statt SQL-Bibliothek

**Kontext.** PostgreSQL und H2 unterscheiden sich in wenigen Punkten: Zeitraster, Kollation,
Identity-Neustart. Weitere Datenbanken sollen von Anwendungen ergänzt werden können.

**Entscheidung.** `SqlDialect` ist eine kleine Schnittstelle mit Standardimplementierungen. Der
Compiler erzeugt Standard-SQL und fragt den Dialekt nur nach den abweichenden Bausteinen. Der Dialekt
wird automatisch über den Produktnamen der `DataSource` gewählt.

**Alternativen.** jOOQ: mächtig, aber eine große Abhängigkeit mit eigener Lizenzfrage für kommerzielle
Datenbanken. Hibernate-Dialekte: setzen JPA voraus ([BE-04](#be-04-jdbcclient-statt-jpa)).

**Konsequenzen.** Ein neuer Dialekt sind wenige Methoden ([8.1](08-erweitern.md#81-eigener-sql-dialekt)).
Der Compiler setzt aber `NULLS LAST`, `IS NOT DISTINCT FROM`, `ESCAPE` und `LIMIT/OFFSET` voraus.
Datenbanken ohne diese Syntax (MySQL, SQL Server) brauchen eine Erweiterung der Schnittstelle
([7.6](07-architektur-und-code.md#76-bekannte-grenzen)).

## BE-08 Binäre Sortierung von Text

**Kontext.** Die Referenz vergleicht Strings nach Codepoints (`'Z' < 'a'`). PostgreSQL sortiert je
nach Datenbank-Kollation sprachabhängig (`'a' < 'Z'` bei `de_DE`). Sortierung, Bereichsvergleiche
und Top-N-Auswahl würden sich unterscheiden.

**Entscheidung.** Textausdrücke in Gruppierung, Sortierung, `<`/`>`-Vergleichen und Spaltenwerten
bekommen `COLLATE "C"` (PostgreSQL). H2 vergleicht standardmäßig binär. Gleichheit und `IN` bleiben
ohne Kollation.

**Alternativen.** Datenbank-Kollation übernehmen: natürlicher für Nutzer, aber nicht deterministisch
über Datenbanken hinweg und nicht mit der Referenz vergleichbar.

**Konsequenzen.** Gleiche Reihenfolge auf allen Datenbanken. Nutzer sehen Großbuchstaben vor
Kleinbuchstaben und Umlaute hinter `z`. Indizes mit Datenbank-Kollation helfen beim Sortieren nach
Text nicht. Listen der Metadaten (Chart-Titel usw.) sortieren dagegen nach `LOWER(…)`, wie die
Referenz.

## BE-09 Gleichstände über die Gruppenschlüssel auflösen

**Kontext.** Bei gleichen Sortierwerten behält die Referenz die Reihenfolge des ersten Auftretens in
ihren Daten. SQL kennt keine solche Reihenfolge, und ohne eindeutige Sortierung sind Seiten mit
`row_offset` nicht stabil.

**Entscheidung.** Nach den gewünschten Sortierschlüsseln folgen immer alle Gruppierungsspalten
aufsteigend. Sortiert wird über Ordinalzahlen (`ORDER BY 2 DESC NULLS LAST, 1 ASC NULLS LAST`).

**Alternativen.** Reihenfolge offen lassen: Seiten könnten Zeilen doppelt zeigen oder auslassen.
Eine künstliche Zeilennummer der Fakten-Tabelle: existiert in fremden Tabellen nicht.

**Konsequenzen.** Deterministische, seitenstabile Ergebnisse. Bei Gleichstand weicht die Reihenfolge
von der Referenz ab. Die Orakel-Tests vergleichen solche Fälle ohne Reihenfolge, das Benutzerhandbuch
erwähnt die Abweichung.

## BE-10 Gespeicherte Metriken sind SQL der Zieldatenbank

**Kontext.** Gespeicherte Metriken wie `SUM(revenue) / COUNT(*)` werden in der Referenz von einer
kleinen Ausdruckssprache ausgewertet. Echte Datasets brauchen die Funktionen ihrer Datenbank
(`FILTER (WHERE …)`, `date_part`, `PERCENTILE_CONT`).

**Entscheidung.** `expression` ist SQL der Zieldatenbank und wird unverändert, in Klammern, in die
Abfrage eingesetzt. Nur die Host-Anwendung kann Metriken registrieren (per Code oder Migration),
Clients können sie nur per Name referenzieren. Ad-hoc-Metriken aus Requests sind auf eine Whitelist
aus Aggregat und Spalte beschränkt.

**Alternativen.** Eigene Ausdruckssprache mit Übersetzer: sicher, aber eingeschränkt und aufwendig.
Freies SQL vom Client (wie Supersets `SQL`-Metriken): öffnet die API für SQL-Injection.

**Konsequenzen.** Volle Ausdruckskraft der Datenbank für Metriken. Metriken sind Code, der in Reviews
geprüft werden muss. Ungequotete Spaltennamen müssen zur Schreibweise der Datenbank passen, H2 läuft
deshalb mit `DATABASE_TO_LOWER=TRUE`. Ein Fehler in einer Metrik zeigt sich erst bei der Abfrage
(500 `GENERIC_DB_ENGINE_ERROR`). Ein Test, der jede Metrik einmal ausführt, fängt das ab
([9.4](09-testen.md#94-tests-in-der-host-anwendung)).

## BE-11 Zeit als UTC-Wandzeit und Epoch-Millisekunden

**Kontext.** Die Referenz rechnet ausschließlich in UTC und liefert Zeitwerte als Epoch-Millisekunden.
JDBC-Treiber, JVM und Datenbank-Sessions haben jeweils eigene Zeitzonen.

**Entscheidung.** Zeitparameter werden als UTC-`LocalDateTime` gebunden, `TIMESTAMP`-Werte als
UTC-Wandzeit gelesen, beides mit festen Zielklassen statt `getObject()`. Die Ausgabe ist immer
Epoch-ms. „Jetzt“ kommt aus einer `Clock`-Bean, die per `fixed-now` festgesetzt werden kann.

**Alternativen.** `java.sql.Timestamp` mit JVM-Zeitzone: Ergebnisse hingen von der Serverkonfiguration
ab. `timestamptz` überall: verlangt Kontrolle über fremde Fakten-Tabellen.

**Konsequenzen.** Ergebnisse sind unabhängig von JVM- und Rechnerzeitzone, die Tests laufen
trotzdem zusätzlich mit `user.timezone=UTC`. Bei `timestamptz`-Spalten bleibt die Session-Zeitzone
relevant: Anwendungen setzen sie auf UTC ([Integrationsguide, Schritt 3](03-integrationsguide.md#schritt-3-analysedaten-anbinden)).
Die feste Uhr macht Demo und Tests deterministisch und gilt auch für `changed_on` und
`queried_dttm`. Der Ergebnis-Cache misst seine TTL bewusst mit der Systemuhr, damit Einträge auch bei
fester Uhr ablaufen ([13.6](13-implementierungsdetails.md#136-ergebnis-cache)).

## BE-12 Zahlen auf 15 signifikante Stellen runden

**Kontext.** Summen und Mittelwerte über Gleitkommazahlen enthalten Rundungsrauschen
(`0.30000000000000004`). Die Referenz rundet in JavaScript auf 15 Stellen, `NUMERIC`-Spalten liefern
in Java `BigDecimal` mit Nachkommastellen (`300.00`).

**Entscheidung.** `QueryExecutor.number` rundet jeden Gleitkommawert auf 15 signifikante Stellen und
gibt ganzzahlige Werte unter 2^53 als Ganzzahl aus. `BigDecimal` ohne Nachkommaanteil wird zu `long`.

**Alternativen.** Rohwerte ausliefern: Abweichungen zur Referenz in der letzten Stelle, unschöne
Anzeige. Auf feste Nachkommastellen runden: verfälscht kleine Werte.

**Konsequenzen.** Identische Zahlen wie die Referenz und saubere JSON-Ausgabe. Werte mit mehr als 15
signifikanten Stellen verlieren Genauigkeit, wie in JavaScript ohnehin.

## BE-13 Eigener Ergebnis-Cache

**Kontext.** Dashboards laden viele Charts gleichzeitig, oft mit identischen Abfragen, und
Auto-Refresh wiederholt sie. Das Frontend kann mit `force: true` frische Daten verlangen und zeigt
`is_cached` an.

**Entscheidung.** Ein kleiner In-Memory-LRU-Cache mit TTL in der Bibliothek
(Standard 5 Minuten, 500 Einträge). Der Schlüssel enthält Dataset, Ergebnistyp, die Abfrage als
gesendeten JSON-Text und die aufgelösten Zeitgrenzen.

**Alternativen.** Spring Cache Abstraction: verlangt `@EnableCaching` und einen Cache-Provider in der
Anwendung, Proxies und eine Konfiguration, die die Bibliothek nicht vorgeben sollte. Kein Cache:
höhere Datenbanklast bei Dashboards.

**Konsequenzen.** Keine zusätzliche Abhängigkeit, funktioniert ohne Konfiguration. Der Cache ist pro
Instanz, nicht verteilt. Änderungen an Fakten-Tabellen erscheinen erst nach der TTL, außer bei
`force` oder `ResultCache.clear()`. `cache_timeout` einzelner Charts wird nicht ausgewertet.

## BE-14 Keine Sicherheitsschicht in der Bibliothek

**Kontext.** Jede Anwendung hat ihr eigenes Anmeldeverfahren (OIDC, Sessions, API-Keys) und eigene
Rollen. Eine eingebaute Sicherheitsschicht würde mit der Konfiguration der Anwendung konkurrieren.

**Entscheidung.** Die Bibliothek prüft weder Anmeldung noch Rechte. Die Anwendung schützt die Pfade
unter `api-prefix` mit Spring Security wie ihre eigenen Endpunkte. CORS ist optional und nur aktiv,
wenn Origins konfiguriert sind.

**Alternativen.** Eingebaute Rollen (Viewer/Editor): passen selten zu bestehenden Rollenmodellen.
Eigener Security-Filter: Reihenfolgeprobleme mit Spring Security.

**Konsequenzen.** Ohne Konfiguration ist die API offen. Der Integrationsguide zeigt deshalb eine
vollständige Absicherung mit JWT und Rollen. Rechte je Dataset sind Aufgabe der Anwendung,
[Kapitel 8.4](08-erweitern.md#84-zugriffsregeln-je-dataset) zeigt das Muster.

## BE-15 Explizite Transaktionen

**Kontext.** Mehrschritt-Operationen (Chart anlegen und an Dashboards hängen, Chart löschen und aus
allen Dashboards entfernen) müssen atomar sein. Die Beans entstehen in `@Bean`-Methoden einer
Auto-Konfiguration.

**Entscheidung.** Die Services nutzen ein `TransactionTemplate` über dem `PlatformTransactionManager`
der Anwendung (sonst einen `DataSourceTransactionManager`). Es gibt kein `@Transactional`.

**Alternativen.** `@Transactional`: hängt von Proxy-Einstellungen und `@EnableTransactionManagement`
der Anwendung ab und versteckt die Transaktionsgrenze.

**Konsequenzen.** Transaktionen funktionieren unabhängig von der Konfiguration der Anwendung, die
Grenze ist im Code sichtbar. Validierungen laufen vor der Transaktion. Zwei gleichzeitige Requests
können deshalb dieselbe Prüfung bestehen. Die Datenbank-Constraints sichern dann die Konsistenz, und
ein dabei verletzter Slug wird wie bei der Validierung als 409 gemeldet
([13.9](13-implementierungsdetails.md#139-schreibende-abläufe)).

## BE-16 Datasets nur über Code oder Migrationen

**Kontext.** Ein Dataset definiert, welche Tabellen und Spalten abfragbar sind und welches SQL in
Metriken steckt. Das ist eine Sicherheitsgrenze ([BE-10](#be-10-gespeicherte-metriken-sind-sql-der-zieldatenbank)).

**Entscheidung.** Datenbanken und Datasets sind über REST nur lesbar, wie in der Referenz.
Anwendungen registrieren sie mit `DatabaseRepository`/`DatasetRepository` oder per SQL-Migration,
mit festen IDs.

**Alternativen.** Schreibende Dataset-Endpunkte wie in Superset: würden Freigabeprozesse und
SQL-Prüfung im Backend erfordern.

**Konsequenzen.** Datasets sind versioniert, überprüfbar und auf allen Umgebungen gleich. Änderungen
brauchen ein Deployment oder eine Migration und danach `evictCache()` bzw. einen Neustart.

## BE-17 Fehlerformat und Fehlerbehandlung nur für eigene Controller

**Kontext.** Das Frontend wertet Fehler im Superset-Format aus (`message`, `errors[].error_type`).
Die Anwendung hat ihre eigene Fehlerbehandlung für ihre Endpunkte.

**Entscheidung.** `ApiExceptionHandler` gilt per `assignableTypes` nur für die vier Controller der
Bibliothek. 400/404/409 tragen Text oder Feldfehler, 422 einen `errors[]`-Eintrag mit `error_type`,
Datenbankfehler 500 `GENERIC_DB_ENGINE_ERROR` mit der Meldung der Datenbank.

**Alternativen.** Globaler `@ControllerAdvice`: würde Fehler der Anwendung umformatieren.
`ProblemDetail` (RFC 9457): Standard, aber nicht das Format, das das Frontend erwartet.

**Konsequenzen.** Die Anwendung bleibt unberührt. Datenbankmeldungen gelangen zum Client, was bei der
Fehlersuche hilft, aber Tabellen- und Spaltennamen preisgibt. Anwendungen mit strengeren Vorgaben
können die Meldung in einem eigenen Filter kürzen.

## BE-18 Dashboard-Verknüpfungen als abgeleitete Tabelle

**Kontext.** Welche Charts zu einem Dashboard gehören, steht in `position_json`. Für „In welchen
Dashboards ist Chart X?“ (Chart-Liste, Löschen) müsste jedes Dashboard-Dokument gelesen werden.

**Entscheidung.** `qd_dashboard_chart` spiegelt die Chart-Kacheln. Sie wird bei jedem Schreiben eines
Dashboards vollständig neu geschrieben. Die Quelle der Wahrheit bleibt `position_json`.

**Alternativen.** Nur aus `position_json` ableiten: Volltextsuche in Text-JSON. Verknüpfungen als
führende Daten: das Layout müsste daraus rekonstruiert werden.

**Konsequenzen.** Schnelle Rückwärtssuche über einen Index. Wer `qd_dashboard` per SQL ändert, muss
die Tabelle mitpflegen. `chart_id` hat bewusst keinen Fremdschlüssel, weil `position_json` auf
gelöschte Charts zeigen darf.

## BE-19 Tests gegen H2 und ein eingebettetes PostgreSQL

**Kontext.** Die Engine erzeugt dialektabhängiges SQL. Tests nur gegen H2 würden PostgreSQL-Fehler
nicht finden. Docker steht nicht auf jedem Entwicklungsrechner und nicht in jeder CI zur Verfügung.

**Entscheidung.** Alle API- und Orakel-Tests laufen auf H2 und zusätzlich auf einem eingebetteten
PostgreSQL 18 (`io.zonky.test:embedded-postgres`), das als Binärpaket aus Maven Central kommt.

**Alternativen.** Testcontainers: realistischer, setzt aber Docker voraus. Nur H2 im
PostgreSQL-Modus: bildet `date_bin`, Kollationen und Typen nicht ab.

**Konsequenzen.** `./gradlew build` prüft beide Datenbanken ohne Docker. Der erste Build lädt die
PostgreSQL-Binärdateien. Die Tests verdoppeln sich (`PostgresApiTest`, `PostgresOracleTest`).

## BE-20 Strenger Build

**Kontext.** Eine Bibliothek wird in fremden Anwendungen eingesetzt. Warnungen und ungetestete Zweige
werden dort zu schwer auffindbaren Fehlern.

**Entscheidung.** Kompilieren mit `-Xlint:all -Werror`, Tests mit festen Zeitzonen und Locale,
Abdeckungsprüfung im Build (Zeilen ≥ 90 %, Zweige ≥ 80 %), Versionen aus der Spring-Boot-BOM und einem
Versionskatalog.

**Alternativen.** Warnungen zulassen, Abdeckung nur berichten: weniger Reibung, aber schleichender
Qualitätsverlust.

**Konsequenzen.** Jede neue Warnung muss behoben oder begründet unterdrückt werden. Neue Logik braucht
Tests, sonst scheitert `./gradlew build`.

## BE-21 Beispielanwendung als eigener Build

**Kontext.** Der Integrationsguide zeigt Code für Host-Anwendungen (Flyway, zweite Datenquelle, JWT,
Dataset-Rechte). Code in einer Doku veraltet unbemerkt.

**Entscheidung.** `backend/examples/reporting-service` ist eine echte Host-Anwendung mit Tests. Sie ist
ein eigener Gradle-Build, der den Bibliotheks-Build über `includeBuild("../..")` einbindet. Ihre
Abhängigkeit lautet wie in einem fremden Projekt (`de.jentsch.quasardashboard:quasar-dashboard-backend`).

**Alternativen.** Als Modul im Bibliotheks-Build: wäre bei jedem Build geprüft, sähe aber nicht wie
eine echte Einbindung aus (Projektabhängigkeit, gemeinsame Build-Regeln). Nur Code-Schnipsel in der
Doku: ungeprüft.

**Konsequenzen.** Die Beispiele sind lauffähig und getestet. `./gradlew build` baut die
Beispielanwendung nicht mit, sie muss bei Änderungen an der öffentlichen API zusätzlich gebaut werden
([12.10](12-am-backend-entwickeln.md#1210-die-beispielanwendung)).

## BE-22 Dev-Proxy statt CORS in der Entwicklung

**Kontext.** Frontend-Dev-Server und Backend laufen auf verschiedenen Ports. Direkte Aufrufe brauchen
CORS, und der Origin ändert sich, sobald der Dev-Server auf einen anderen Port ausweicht.

**Entscheidung.** Der Quasar-Dev-Server leitet `/api` an das Backend weiter, wenn `QD_API_PROXY` gesetzt
ist. Der Proxy setzt den `Host` auf das Ziel und entfernt den `Origin`-Header. Der direkte Aufruf mit
CORS bleibt als Alternative dokumentiert.

**Alternativen.** CORS für alle lokalen Ports öffnen: ungenau und eine Einstellung, die versehentlich in
Produktion landen könnte. Nur direkter Aufruf: bricht bei jedem Portwechsel.

**Konsequenzen.** Die Entwicklung entspricht dem empfohlenen Produktionsaufbau mit Reverse Proxy und
gleichem Origin. Ohne das Entfernen des `Origin`-Headers würde Spring `POST`- und `PUT`-Anfragen als
Cross-Origin werten und mit 403 ablehnen
([12.5](12-am-backend-entwickeln.md#125-frontend-und-backend-zusammen-dev-proxy)).

## BE-23 Optimistisches Sperren mit Versionsspalte

**Kontext.** Zwei Personen bearbeiten dasselbe Dashboard oder denselben Chart. Ohne Prüfung
überschreibt das zweite Speichern die Änderungen des ersten unbemerkt (Last Write Wins). Auch der
Filterdialog und der Bearbeitungsmodus desselben Dashboards schreiben getrennt.

**Entscheidung.** `qd_chart` und `qd_dashboard` bekommen eine Spalte `version`, die jedes Schreiben
hochzählt. Ein `PUT` darf die erwartete Version mitsenden; das `UPDATE` trägt sie als Bedingung, ein
Fehlschlag ergibt 409 mit Feldfehler `version`. Ohne `version` im Body bleibt das alte Verhalten.

**Alternativen.** `changed_on` als Version: mit `fixed-now` für alle Änderungen gleich und nur auf
Millisekunden genau. `ETag`/`If-Match`-Header: sauberer HTTP-Stil, aber ein neuer Mechanismus in
Client, Mock und CORS-Konfiguration. Pessimistische Sperren: brauchen Sperr-Verwaltung und
Zeitüberschreitungen.

**Konsequenzen.** Bestehende Datenbanken brauchen die Spalte (`ALTER TABLE … ADD COLUMN IF NOT EXISTS`
in `schema.sql`, Flyway-Migration bei `initialize-schema: never`). Clients, die `version` nicht
senden, bleiben kompatibel. Das Frontend zeigt bei 409 „Jemand anderes hat inzwischen gespeichert“
und behält die Eingaben.

## BE-24 Harte Grenzen für Abfragen

**Kontext.** `row_limit: null` hieß „ohne Limit“, ein Request durfte beliebig viele Abfragen enthalten
und die Laufzeit war nur durch die Datenbank begrenzt. Ein einzelner Request konnte so Speicher und
Verbindungen der Instanz binden; der Ergebnis-Cache konnte riesige Ergebnisse halten.

**Entscheidung.** `row_limit` fehlt oder ist `null` → das Maximum (50 000, einstellbar nach unten);
höchstens 100 Abfragen je Request; `Statement.setQueryTimeout` aus `query.timeout` (30 s) mit 504
`BACKEND_TIMEOUT_ERROR`; nur Ergebnisse bis 10 000 Zeilen kommen in den Cache. Das Mock-Backend
verhält sich gleich (außer dem Timeout). Das Zeitlimit gilt für jede Anweisung auf den Analysedaten,
seit November 2026 auch für die Wertelisten der Filter (`GET /dataset/{id}/column/{column}/values`),
die zunächst daran vorbeiliefen.

**Alternativen.** Nur `statement_timeout` in der Datenbank: hängt an der Konfiguration jedes Hosts
und greift nicht bei H2. Ein Speicherbudget für den Cache: genauer, aber teuer zu messen.

**Konsequenzen.** Das SQL trägt immer ein `LIMIT`. Exporte über 50 000 Zeilen brauchen Paginierung.
Der Timeout gilt je Anweisung, eine `samples`-Abfrage mit `COUNT(*)` kann also bis zum Doppelten
dauern.

## BE-25 Datenbankfehler nur mit Referenz

**Kontext.** 500 `GENERIC_DB_ENGINE_ERROR` gab die Meldung der Datenbank an den Client weiter. Sie
kann Tabellen-, Spalten- und Schemanamen oder Teile des SQL enthalten.

**Entscheidung.** Die Antwort enthält nur `Database error (reference xxxxxxxx)`, das Log die volle
Meldung mit derselben Referenz. `quasar-dashboard.expose-database-errors: true` stellt das alte
Verhalten für die Entwicklung wieder her.

**Alternativen.** Meldungen filtern (etwa nur den ersten Satz): unzuverlässig je Datenbank.
Immer ausliefern: bequem, aber ein Informationsleck in Produktion.

**Konsequenzen.** Fehlersuche läuft über das Log; die Referenz verbindet Meldung im Frontend und
Logzeile. Tests, die auf Datenbankmeldungen prüfen, setzen die Property.
