---
typ: analyse
quellen:
  - docs/DECISIONS.md (ADR-027)
  - docs/backend-handbuch/14-architekturentscheidungen.md (BE-23 … BE-25)
  - docs/backend-handbuch/05-rest-api.md (5.2, 5.3, 5.8)
  - CHANGELOG.md
  - .github/workflows/ci.yml
aktualisiert: 2026-10-22
tags: [review, sicherheit, verfuegbarkeit, backend, frontend]
---

# Code-Review Oktober 2026 und seine Maßnahmen

Ergebnis eines Code-Reviews des ganzen Repositorys (Gespräch, 2026-10-22) und wie die neun
Maßnahmen umgesetzt wurden. Das Review fand keine Fehler in der Korrektheit der Abfragen. Die Risiken
lagen bei Verfügbarkeit, Rechten und Datenverlust.

## Befunde und Umsetzung

| Nr. | Befund (Schwere)                                                                                        | Umsetzung                                                                                                                | Quelle                                                                                                            |
| --: | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
|   1 | `row_limit: null` hieß „ohne Limit“, beliebig viele Abfragen je Request, Cache ohne Größengrenze (hoch) | `null` = Maximum 50 000, höchstens 100 Abfragen, nur Ergebnisse bis 10 000 Zeilen im Cache; beide Backends               | [BE-24](../../docs/backend-handbuch/14-architekturentscheidungen.md), [Query-Engine](../konzepte/query-engine.md) |
|   2 | `GET /chart/{id}/data` lief auf `query_context.datasource`, nicht auf `datasource_id` (mittel)          | Gespeicherte Abfragen laufen immer auf `datasource_id`; Speichern prüft die Übereinstimmung (400)                        | [Kap. 5.7, 5.8](../../docs/backend-handbuch/05-rest-api.md)                                                       |
|   3 | Keine CI (mittel)                                                                                       | GitHub Actions: Frontend auf Windows, Gradle auf Ubuntu, Fixture-Abgleich, nächtliche E2E, Dependency Review, Dependabot | [ci.yml](../../.github/workflows/ci.yml), [Teststrategie](../konzepte/teststrategie.md)                           |
|   4 | Kein Zeitlimit für Analyseabfragen (mittel)                                                             | `quasar-dashboard.query.timeout` (30 s) über `setQueryTimeout`, Antwort 504 `BACKEND_TIMEOUT_ERROR`                      | [BE-24](../../docs/backend-handbuch/14-architekturentscheidungen.md)                                              |
|   5 | CSV-Formel-Injektion (mittel)                                                                           | Textzellen mit `=`, `+`, `-`, `@`, Tab, CR am Anfang bekommen `'`; beide Backends                                        | [Kap. 5.8](../../docs/backend-handbuch/05-rest-api.md)                                                            |
|   6 | Beispielfilter: fester Pfad, lässt im Zweifel durch, Body unbegrenzt (niedrig)                          | Pfad unter Kontextpfad und `api-prefix`, Viewer ohne erkennbares Dataset → 403, Body bis 1 MiB (413)                     | [Reporting-Service](../entitaeten/reporting-service.md)                                                           |
|   7 | Gleichzeitiges Bearbeiten überschrieb Änderungen still (mittel)                                         | Spalte `version`, bedingtes `UPDATE`, 409 mit Feldfehler `version`; Frontend sendet und übernimmt die Version            | [BE-23](../../docs/backend-handbuch/14-architekturentscheidungen.md), [REST-Vertrag](../konzepte/rest-vertrag.md) |
|   8 | Datenbankmeldungen in der Fehlerantwort (niedrig)                                                       | Antwort nur mit Referenz, Meldung im Log; `expose-database-errors` für die Entwicklung                                   | [BE-25](../../docs/backend-handbuch/14-architekturentscheidungen.md)                                              |
|   9 | CSV-Dateiname filterte nur `"`; JSDoc nannte `fetch` eine Testhilfe (niedrig)                           | Steuerzeichen, `"` und `\` werden entfernt (beide Backends); JSDoc nennt Token-Erneuerung                                | [CHANGELOG](../../CHANGELOG.md)                                                                                   |

Commits: `75cc3dd` (Mock-Backend), `967a628` (Java-Bibliothek), `543332a` (Beispielanwendung),
`2eb8a69` (Frontend), `bce9bac` (CI), `55f9a60` (Doku). Zusammengefasst in
[ADR-027](../../docs/DECISIONS.md).

## Bemerkenswerte Entscheidungen bei der Umsetzung

- **`version` statt `changed_on`.** Das Review schlug `changed_on` als Vorbedingung vor. Mit
  `fixed-now` tragen aber alle Änderungen denselben Zeitstempel, die Prüfung wäre wirkungslos.
  Deshalb eine eigene Spalte ([Determinismus](../konzepte/determinismus.md)).
- **Optional für Clients.** Ohne `version` im Body prüft der Server nicht. Skripte und ältere Clients
  laufen weiter; hochgezählt wird trotzdem.
- **Auch Nebenwirkungen zählen.** Hängt `POST /chart/` einen Chart an ein Dashboard an oder entfernt
  `DELETE /chart/{id}` ihn, steigt die Version des Dashboards. Wer das Dashboard gerade bearbeitet,
  bekommt beim Speichern 409, statt die Kachel unbemerkt wieder zu entfernen.
- **Filterdialog und Bearbeitungsmodus.** Beide schreiben dasselbe Dashboard. Der Store übernimmt die
  Version aus der Antwort von `PUT …/filters`, damit ein späteres Speichern im Bearbeitungsmodus
  nicht am eigenen Filter-Speichern scheitert.
- **Prüfung vor der Validierung.** Ein veralteter Stand ergibt 409, auch wenn der Body zusätzlich
  Feldfehler hätte. Wer neu lädt, verliert die fehlerhaften Eingaben ohnehin.
- **Schema-Upgrade.** `schema.sql` ergänzt die Spalte per `ALTER TABLE … ADD COLUMN IF NOT EXISTS`;
  Hosts mit Flyway brauchen eine eigene Migration (Beispiel: `V3__…`).
- **Timeout nur im Java-Backend.** Das Mock-Backend rechnet im Speicher und kennt kein Zeitlimit; die
  übrigen Grenzen verhalten sich in beiden Backends gleich.

## Nicht umgesetzt (Hinweise des Reviews)

- Kein OpenAPI, keine Bean Validation, kein `ProblemDetail`: bewusst (BE-06, Superset-kompatibles
  Fehlerformat).
- Dataset-Cache je Instanz ohne Invalidierung: dokumentiert, keine Änderung
  ([Metadaten-Speicher](../konzepte/metadaten-speicher.md)).

## Siehe auch

- [REST-Vertrag](../konzepte/rest-vertrag.md)
- [Query-Engine](../konzepte/query-engine.md)
- [Ergebnis-Cache](../konzepte/ergebnis-cache.md)
- [Metadaten-Speicher](../konzepte/metadaten-speicher.md)
- [Teststrategie](../konzepte/teststrategie.md)
- [Bekannte Probleme](bekannte-probleme.md)
