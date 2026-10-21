---
typ: konzept
quellen:
  - packages/mock-backend/src/shared/time-range.ts
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/time/TimeRange.java
  - docs/DECISIONS.md (ADR-007, ADR-008, ADR-009)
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
- `Last <n> <einheit>`, `Next <n> <einheit>`
- `<since> : <until>`; jede Seite ist ISO-8601, `today`, `now`, `<n> <einheit> ago`,
  `<n> <einheit> later` oder leer (offen)

Intervalle sind halboffen `[since, until)`, alles in UTC. Einheiten unter einem Tag (Sekunden,
Minuten, Stunden) zählen ab `now`, alle anderen ab `today` (UTC-Mitternacht von `now`). Ein Bereich
mit `since > until` ist ungültig ([ADR-008](../../docs/DECISIONS.md),
[TimeRange.java](../../backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/time/TimeRange.java)).

## Eine Grammatik, drei Orte

| Ort          | Umsetzung                                                                                      |
| ------------ | ---------------------------------------------------------------------------------------------- |
| Mock-Backend | `packages/mock-backend/src/shared/time-range.ts` (Original)                                    |
| Bibliothek   | bettet dieselbe Datei beim Build ein, einzige erlaubte Abhängigkeit zum Mock-Backend (ADR-007) |
| Java-Backend | `TimeRange.java`, Nachbau mit identischer Grammatik, geprüft von `TimeRangeTest` (40 Fälle)    |

## Das „jetzt“

Relative Bereiche hängen von `now` ab. Damit Vorschau, Mock-Backend und Java-Backend dasselbe
Intervall zeigen, ist `now` überall injizierbar und in Demo und Tests auf 2026-06-30 festgelegt,
siehe [Determinismus](determinismus.md).

## Siehe auch

- [Query-Engine](query-engine.md)
- [Abhängigkeitsregeln](abhaengigkeitsregeln.md)
