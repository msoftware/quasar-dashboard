---
typ: konzept
quellen:
  - docs/DECISIONS.md (ADR-026)
  - docs/backend-handbuch/01-ueberblick.md (1.7)
  - docs/backend-handbuch/09-testen.md
  - README.md
  - docs/developer-guide/11-backend-anbindung.md
aktualisiert: 2026-10-21
tags: [tests, backend, mock-backend]
---

# Orakel-Tests

Der Mechanismus, der sicherstellt, dass das Java-Backend dieselben Zahlen liefert wie die
Referenz-Engine des Mock-Backends. Das Mock-Backend ist das „Orakel“: Was es für eine Abfrage
ausgibt, gilt als richtig (BE-02).

## Ablauf

```mermaid
flowchart LR
  mb[Mock-Backend<br/>Query-Engine] -->|pnpm --filter @jentsch/mock-backend<br/>export:backend-fixtures| fx[Fixtures in backend/<br/>Beispieldaten + 86 Fälle]
  fx --> h2[OracleTest<br/>H2]
  fx --> pg[PostgresOracleTest<br/>PostgreSQL 18 eingebettet]
```

Jeder Fall ist ein `QueryObject` mit dem erwarteten Ergebnis. Die Java-Tests führen ihn aus und
vergleichen Zeile für Zeile ([Kap. 9](../../docs/backend-handbuch/09-testen.md)). PostgreSQL läuft
eingebettet, ohne Docker.

## Grenzen des Vergleichs

- Die Referenz behält bei gleichen Sortierwerten die Reihenfolge des ersten Auftretens, SQL kann das
  nicht. Solche Ergebnisse vergleicht der Test ohne Reihenfolge, und Fälle, in denen
  `row_offset`/`row_limit` eine Gleichstandsgruppe zerteilen würde, sind ausgeschlossen
  ([ADR-026](../../docs/DECISIONS.md)).
- Gespeicherte Metriken sind im Java-Backend SQL, in der Referenz eine eigene Ausdruckssprache
  (BE-10). Beide müssen für die Fixtures dasselbe Ergebnis liefern.

## Für eigene Backends

Das Muster funktioniert in jeder Sprache: dieselben `QueryObject`s an das eigene Backend und an die
Referenz schicken und vergleichen ([Entwicklerhandbuch, Kap. 11](../../docs/developer-guide/11-backend-anbindung.md)).

```ts
import { createDb, executeQuery } from '@jentsch/mock-backend'

const db = createDb()
const expected = executeQuery(db.datasets.get(1)!, db.rows(1), query, db.now())
```

## Gleichstände im Series-Limit

Seit Commit `ca4446d` lösen beide Backends einen Gleichstand im Rang gleich auf: der kleinere
Serienwert gewinnt, `NULL` zuletzt. Der Fall „series limit breaks rank ties by the series value“
(Umsätze nach `region` und `quantity`, die Mengen 2 und 14 teilen sich Rang 2) hält die Regel fest
und wird in exakter Reihenfolge verglichen. Vorher wich die Referenz ab, siehe
[Bekannte Probleme, P-04](../analysen/bekannte-probleme.md).

## Wann neu exportieren

Nach jeder Änderung an Seed oder Engine des Mock-Backends. Schlägt `OracleTest` nach solchen
Änderungen fehl, sind meist die Fixtures veraltet
([Kap. 12, Fehlertabelle](../../docs/backend-handbuch/12-am-backend-entwickeln.md)).

**Offen:** Das Exportskript (`export:backend-fixtures`) und das Format der Fixtures sind noch nicht
eingelesen, etwa wie Metrik-Ausdrücke für beide Seiten passend gemacht werden.

## Siehe auch

- [Query-Engine](query-engine.md)
- [Teststrategie](teststrategie.md)
- [Mock-Backend](../entitaeten/mock-backend.md)
