---
typ: konzept
quellen:
  - packages/mock-backend/src/shared/time-range.ts
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/time/TimeRange.java
  - docs/DECISIONS.md (ADR-007, ADR-008, ADR-009)
  - docs/developer-guide/11-backend-anbindung.md
  - docs/backend-handbuch/06-query-engine.md (6.7)
  - docs/developer-guide/02-architektur.md (2.1)
aktualisiert: 2026-10-21
tags: [zeit, query-engine, gemeinsam]
---

# Zeitbereiche

Ausdrücke wie „Last week“ oder „2026-01-01 : now“, die Filter und Charts auf ein Zeitintervall
beschränken. Die Grammatik existiert dreimal und muss überall gleich rechnen: im Mock-Backend, in
der Bibliothek (Vorschau im Zeitbereichs-Picker) und im Java-Backend.

## Grammatik

- `No filter`, leer oder `null`: kein Filter
- `Last day|week|month|quarter|year`
- `Last <n> <einheit>`, `Next <n> <einheit>`; Einheiten `second(s)`, `minute(s)`, `hour(s)`,
  `day(s)`, `week(s)`, `month(s)`, `quarter(s)`, `year(s)` und Kürzel wie `s`, `min`, `h`, `d`, `w`,
  `y`. Kapitel 11 des Entwicklerhandbuchs nennt Quartale und Kürzel nicht, der Code akzeptiert sie
  ([time-range.ts](../../packages/mock-backend/src/shared/time-range.ts)).
- `<since> : <until>`; jede Seite ist ISO-8601, `today`, `now`, `<n> <einheit> ago`,
  `<n> <einheit> later` oder leer (offen)

Intervalle sind halboffen `[since, until)`, alles in UTC. Einheiten unter einem Tag (Sekunden,
Minuten, Stunden) zählen ab `now`, alle anderen ab `today` (UTC-Mitternacht von `now`). Ein Bereich
mit `since > until` ist ungültig ([ADR-008](../../docs/DECISIONS.md),
[TimeRange.java](../../backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/time/TimeRange.java)).

## Beispiele

Aufgelöst mit „jetzt“ = 2026-06-30T14:30:00Z ([Backend-Handbuch 6.7](../../docs/backend-handbuch/06-query-engine.md)):

| Ausdruck                          | `since`           | `until`           |
| --------------------------------- | ----------------- | ----------------- |
| `Last day`                        | 2026-06-29T00:00Z | 2026-06-30T00:00Z |
| `Last week`, `Last 7 days`        | 2026-06-23T00:00Z | 2026-06-30T00:00Z |
| `Last quarter`, `Last 3 months`   | 2026-03-30T00:00Z | 2026-06-30T00:00Z |
| `Last 24 hours`                   | 2026-06-29T14:30Z | 2026-06-30T14:30Z |
| `30 days ago : now`               | 2026-05-31T00:00Z | 2026-06-30T14:30Z |
| `2 hours ago : 30 min later`      | 2026-06-30T12:30Z | 2026-06-30T15:00Z |
| ` : 2025-12-31`                   | offen             | 2025-12-31T00:00Z |
| `2026-06-01T08:00:00+02:00 : now` | 2026-06-01T06:00Z | 2026-06-30T14:30Z |

- Monate, Quartale und Jahre werden am Monatsende gekappt: `Last month` am 31. März ergibt
  `[2026-02-28, 2026-03-31)`.
- Ungültig (422 `INVALID_TIME_RANGE_ERROR`): `yesterday`, ein einzelnes Datum ohne Doppelpunkt,
  `Last 0 days`, umgekehrte Grenzen, unbekannte Einheiten.
- `time_range` wirkt auf `granularity`, sonst auf `main_dttm_col`. Weitere `TEMPORAL_RANGE`-Filter
  werden mit ihm geschnitten; `from_dttm` und `to_dttm` zeigen die engste Grenze.

## Eine Grammatik, drei Orte

| Ort          | Umsetzung                                                                                      |
| ------------ | ---------------------------------------------------------------------------------------------- |
| Mock-Backend | `packages/mock-backend/src/shared/time-range.ts` (Original)                                    |
| Bibliothek   | bettet dieselbe Datei beim Build ein, einzige erlaubte Abhängigkeit zum Mock-Backend (ADR-007) |
| Java-Backend | `TimeRange.java`, Nachbau mit identischer Grammatik, geprüft von `TimeRangeTest` (40 Fälle)    |

Kapitel 11 empfiehlt eigenen Backends, dieselbe abhängigkeitsfreie Datei zu übernehmen, damit
Vorschau und Server nie auseinanderlaufen. Das Java-Backend kann TypeScript nicht nutzen und baut
die Grammatik deshalb nach.

## Das „jetzt“

Relative Bereiche hängen von `now` ab. Damit Vorschau, Mock-Backend und Java-Backend dasselbe
Intervall zeigen, ist `now` überall injizierbar und in Demo und Tests auf 2026-06-30 festgelegt,
siehe [Determinismus](determinismus.md).

## Siehe auch

- [Query-Engine](query-engine.md)
- [Abhängigkeitsregeln](abhaengigkeitsregeln.md)
