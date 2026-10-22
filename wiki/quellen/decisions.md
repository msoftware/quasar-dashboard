---
typ: quelle
quellen:
  - docs/DECISIONS.md
aktualisiert: 2026-10-21
tags: [adr, entscheidungen]
---

# Quelle: Architecture Decision Records (DECISIONS.md)

26 Kurz-ADRs (Englisch) im Format Kontext → Entscheidung → Konsequenz. Sie dokumentieren vor allem
Abweichungen und Präzisierungen gegenüber der ursprünglichen Anforderungsspezifikation (SRS).

Datei: [docs/DECISIONS.md](../../docs/DECISIONS.md)

## Gruppen

| ADRs               | Thema                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| 001–006            | Werkzeuge: TypeScript-Umstellung der Demo, Versionen, ESLint, Quasar-Umgebungsvariablen, MSW 3 |
| 007, 025           | Paketstruktur: Typen per `export type` statt Paketabhängigkeit, Scope `@jentsch`               |
| 008, 009, 013      | Semantik des Mock-Backends, injizierbare Uhr, Tabellen-Paginierung                             |
| 010, 011, 020, 022 | Tests: E2E-Mocking, Testwerkzeuge, Performance-Messung, visuelle Regression                    |
| 012, 017, 014      | Visualisierungen: Lazy-Komponenten, Darstellungsdetails, Summenzeilen                          |
| 015, 016, 018, 023 | Chart-Builder und Dashboard-Ansicht                                                            |
| 019                | Barrierefreiheit und Farben im Dark Mode                                                       |
| 021                | Paketierung der Bibliothek                                                                     |
| 024                | Erweiterungspunkte der öffentlichen API (offener `VizType`, Slots)                             |
| 026                | Spring-Boot-Backend; Details in BE-01 … BE-25 im Backend-Handbuch                              |
| 027                | Schreibschutz, Grenzen für Abfragen und CI nach dem Code-Review                                |

## Kernaussagen

- **ADR-008** legt Semantik fest, die das SRS offenließ: Anker relativer Zeitbereiche, Standard-„jetzt“
  `SEED_NOW`, Series-Limit über `columns[1:]`, Sortierung mit NULL zuletzt, Extra-Filter landen in
  `rejected_filters`, additive Chart-Dashboard-Verknüpfung, `result_type` `query`/`samples`, CSV mit
  ISO-Zeiten.
- **ADR-009**: Option `now` macht die Uhr des Clients injizierbar, damit Vorschau und Backend
  dasselbe Intervall rechnen.
- **ADR-024**: `VizType` ist offen (`BuiltinVizType | string`), eigene Viz-Typen brauchen keinen Cast.
- **ADR-026**: Das Java-Backend übersetzt `QueryObject` in ein SQL-Statement, sortiert Text binär,
  löst Gleichstände über Gruppenschlüssel auf und wird gegen 86 Orakel-Fälle getestet.
- **ADR-027**: optimistisches Sperren mit `version`, `row_limit` ohne Angabe = Maximum, höchstens
  100 Abfragen, Timeout, Datenbankfehler nur mit Referenz, CSV-Schutz, CI
  ([Code-Review 2026-10](../analysen/code-review-2026-10.md)).

## Auffälligkeiten

- ADR-021 nannte `vue-echarts` als gebündelte Abhängigkeit, der Build hält es aber extern. Korrigiert in
  `409349c` ([Widersprüche, W-01](../analysen/widersprueche.md)).

## Betroffene Wiki-Seiten

[Zeitbereiche](../konzepte/zeitbereiche.md), [Determinismus](../konzepte/determinismus.md),
[Query-Engine](../konzepte/query-engine.md), [Dashboard-Layout](../konzepte/dashboard-layout.md),
[Viz-Plugins](../konzepte/viz-plugins.md), [Teststrategie](../konzepte/teststrategie.md),
[Mock-Backend](../entitaeten/mock-backend.md), [Dashboard-Bibliothek](../entitaeten/dashboard-bibliothek.md)
