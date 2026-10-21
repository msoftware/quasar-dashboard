---
typ: entitaet
quellen:
  - docs/developer-guide/02-architektur.md (2.7)
  - docs/backend-handbuch/01-ueberblick.md (1.2)
  - docs/DECISIONS.md (ADR-008)
aktualisiert: 2026-10-21
tags: [extern, vorbild]
---

# Apache Superset (Vorbild)

Die Open-Source-BI-Plattform, an der sich Vertrag und Begriffe des Projekts orientieren. Das Projekt
ist kein Superset-Client, sondern übernimmt dessen Datenmodell und Semantik dort, wo es passt.

## Übernommen

- Feldnamen und Semantik: `form_data`, `QueryContext`, `QueryObject`, `position_json`,
  `json_metadata`, `slice_name`, `viz_type`, `native_filter_configuration`
  ([Entwicklerhandbuch 2.7](../../docs/developer-guide/02-architektur.md)).
- Extra-Filter auf Spalten, die ein Dataset nicht hat, landen in `rejected_filters` statt einen
  Fehler auszulösen (ADR-008).
- Datasets sind über REST nur lesbar (BE-16).
- `GET /dashboard/{id_or_slug}/charts` akzeptiert auch einen Slug (ADR-020).

## Bewusst anders

| Thema                     | Superset             | Dieses Projekt                   |
| ------------------------- | -------------------- | -------------------------------- |
| Query-Parameter in Listen | Rison                | URL-kodiertes JSON in `q`        |
| JSON-Felder               | oft als JSON-Strings | echte JSON-Objekte               |
| SQL Lab, freies SQL       | ja                   | nein, der Client schickt nie SQL |
| Asynchrone Abfragen       | ja                   | nein, der Vertrag ist synchron   |

Quelle: [Backend-Handbuch 1.2](../../docs/backend-handbuch/01-ueberblick.md). Für ein echtes
Superset beschreibt Kapitel 11 des Entwicklerhandbuchs einen Proxy-Ansatz.

## Siehe auch

- [REST-Vertrag](../konzepte/rest-vertrag.md)
