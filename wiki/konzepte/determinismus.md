---
typ: konzept
quellen:
  - docs/backend-handbuch/13-implementierungsdetails.md (13.9, 13.10)
  - README.md (Tests)
  - docs/DECISIONS.md (ADR-008, ADR-009, ADR-022)
  - docs/backend-handbuch/14-architekturentscheidungen.md (BE-11, BE-20)
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/autoconfigure/QuasarDashboardAutoConfiguration.java
aktualisiert: 2026-10-21
tags: [tests, zeit, querschnitt]
---

# Determinismus

Ein Querschnittsprinzip: Demo, Tests und beide Backends sollen bei jedem Lauf dieselben Zahlen,
Bilder und Intervalle liefern, unabhängig von Rechner, Zeitzone und Datum.

## Stellschrauben

| Was         | Frontend / Mock-Backend                                                              | Java-Backend                                               |
| ----------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| „Jetzt“     | `SEED_NOW` = 2026-06-30T00:00:00Z, Option `now` aus `VITE_QD_NOW` (ADR-008, ADR-009) | `quasar-dashboard.fixed-now` (Bean `quasarDashboardClock`) |
| Daten       | Seed 42, in-memory                                                                   | dieselben Beispieldaten aus dem Export                     |
| Zeitzone    | UTC überall                                                                          | UTC-Wandzeit, Ausgabe als Epoch-Millisekunden (BE-11)      |
| Animationen | `testMode`, `VITE_QD_TEST_MODE`, CSS-Animationen aus in Screenshots                  | –                                                          |
| Build       | Screenshots nur Windows/Chromium (ADR-022)                                           | feste Zeitzone und Locale in Tests (BE-20)                 |

## Wichtig: Was die feste Uhr nicht anhalten darf

Die feste Uhr gilt für fachliche Zeit: relative Zeitbereiche, `changed_on`, `queried_dttm`. Die
Lebensdauer der Cache-Einträge misst das Java-Backend dagegen mit der **Systemuhr**. Bis Commit
`d57b631` lief der Cache auf der festen Uhr, und bei gesetztem `fixed-now` liefen Einträge nie ab
(Gespräch, 2026-10-21; siehe [Ergebnis-Cache](ergebnis-cache.md)).

## Folgen

- `changed_on` kommt aus `quasarDashboardClock`. Mit `fixed-now` tragen deshalb alle Änderungen
  denselben Zeitstempel ([Kap. 13.9](../../docs/backend-handbuch/13-implementierungsdetails.md)).
- Die Beispieldaten enden am 2026-06-30. Wer `fixed-now` leert, sieht bei „Last week“ leere Charts.
- Mock-Backend und Java-Backend zeigen in der Demo dieselben Zahlen, weil beide denselben Seed und
  dasselbe „jetzt“ nutzen.

## Siehe auch

- [Zeitbereiche](zeitbereiche.md)
- [Teststrategie](teststrategie.md)
- [Orakel-Tests](orakel-tests.md)
