---
typ: quelle
quellen:
  - docs/developer-guide/11-backend-anbindung.md
aktualisiert: 2026-10-21
tags: [rest, vertrag, backend]
---

# Quelle: Entwicklerhandbuch, Kapitel 11 „Backend-Anbindung“

Was ein Backend leisten muss, damit die Bibliothek mit ihm arbeitet: allgemeine Regeln,
Fehlerformat, Listen, Semantik der Ressourcen, der Kern `POST /chart/data`, die Zeitbereiche, das
Spring-Boot-Backend, ein Superset-Proxy und das Testen gegen die Referenz.

Datei: [docs/developer-guide/11-backend-anbindung.md](../../docs/developer-guide/11-backend-anbindung.md)

## Kernaussagen

- Fünf Wege der Anbindung: Spring-Boot-Bibliothek, eigenes Backend gegen die Mock-Engine als
  Spezifikation, Proxy zu echtem Superset, Adapter zu einer anderen BI-API, Mock-Backend als
  Prototyp.
- Vertragsregeln: JSON-Objekte statt Strings, Hülle `{id, result}` bzw. `{count, ids, result}`,
  POST/PUT liefern das ganze Objekt, Zeiten als Epoch-Millisekunden, keine Cookies, Auth per Header.
- `POST /chart/data` verarbeitet jede Abfrage in sieben Schritten: Zeitfilter, Filter
  (17 Operatoren), Zeitraster, Aggregation mit NULL-Semantik, Series-Limit, Sortierung,
  Paginierung. `result_type` steuert `full`, `samples` und `query`.
- Die Referenz-Engine lässt sich als Testorakel für eigene Backends in jeder Sprache nutzen:
  `executeQuery()` aus `@jentsch/mock-backend` liefert das erwartete Ergebnis.
- Mit Superset spricht man über einen Proxy, der Rison, JSON-Strings, den Layout-Baum, Auth/CSRF und
  den Filter-Endpunkt übersetzt.
- Best Practice: Das Backend soll dieselbe Zeitbereichs-Implementierung nutzen wie der Client.

## Abgleich mit dem Code

- **Fehlerformat:** Das Kapitel zeigte `{message, errors}` als allgemeines Format und nannte
  Feldfehler für 400/422. Beide Backends liefern `errors` nur bei 422 und 500, Feldfehler gibt es bei
  400 und 409 → [Widersprüche, W-02](../analysen/widersprueche.md), im Kapitel korrigiert
  (`ca82515`).
- **Zeitbereiche:** Die Tabelle nennt für `Last <n> <unit>` keine Quartale. Code (Mock und Java)
  akzeptiert auch `quarter(s)` und Kürzel wie `d`, `w`, `y` → ergänzt auf
  [Zeitbereiche](../konzepte/zeitbereiche.md).
- **CORS der Demo:** `http://localhost:9000` und `http://127.0.0.1:9000`, wie im Kapitel
  (`application.yml` der Demo). Das Wiki hatte nur `localhost` genannt und ist korrigiert.
- Alles Übrige (17 Operatoren, `row_limit` bis 50 000, numerische Aggregate, Exporte
  `createDb`/`executeQuery`, `engine/aggregate.ts`) stimmt mit dem Code überein.

## Betroffene Wiki-Seiten

[REST-Vertrag](../konzepte/rest-vertrag.md), [Query-Engine](../konzepte/query-engine.md),
[Zeitbereiche](../konzepte/zeitbereiche.md), [Orakel-Tests](../konzepte/orakel-tests.md),
[Entwicklungsumgebung](../konzepte/entwicklungsumgebung.md),
[Superset](../entitaeten/superset.md), [Widersprüche](../analysen/widersprueche.md)
