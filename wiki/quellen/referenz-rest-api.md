---
typ: quelle
quellen:
  - docs/developer-guide/referenz/rest-api.md
aktualisiert: 2026-10-21
tags: [rest, vertrag, referenz]
---

# Quelle: Referenz „REST-API“ des Entwicklerhandbuchs

Kompakte Nachschlagetabelle aller Endpunkte mit Request- und Antworttypen, dazu Listen-Query,
Antwortformen, Statuscodes, Validierungsregeln und ein vollständiges Beispiel für
`POST /chart/data`. Die Hintergründe stehen in Kapitel 11, echte Requests im REST-Kapitel des
Backend-Handbuchs.

Datei: [docs/developer-guide/referenz/rest-api.md](../../docs/developer-guide/referenz/rest-api.md)

## Kernaussagen

- 19 Endpunkte über fünf Ressourcen; `POST` antwortet mit 201, `DELETE` mit `{"message": "OK"}`,
  `GET /dashboard/{idOrSlug}/charts` mit `{"result": Chart[]}`.
- Filterbar laut Referenz: Datasets `table_name`, `database`, `schema`; Charts `slice_name`,
  `viz_type`, `datasource_id`; Dashboards `dashboard_title`, `published`, `slug`.
- Spaltenwerte: `limit` 1–10 000.
- Validierung: Längen von `slice_name` und `dashboard_title`, Slug-Muster und Eindeutigkeit,
  `row_limit` 0–50 000, `row_offset` ≥ 0, Metriken und Spalten müssen existieren, `SUM`/`AVG`/`MIN`/`MAX`
  nur auf Zahlen, `TEMPORAL_RANGE` nur auf zeitlichen Spalten.

## Abgleich mit dem Code

- **Stimmt:** Endpunkte, Statuscodes 201 und `{"message": "OK"}`, die genannten filterbaren Felder,
  `limit` 1–10 000 (Standard 1000, in der Referenz nicht genannt), alle Validierungsregeln. Die
  gespeicherten Metriken des Beispiels (`total_revenue`, `count`) gibt es im Dataset `sales`.
- **Nicht genannt:** `id` ist in allen Listen filter- und sortierbar; Datenbanken sind nach
  `database_name` und `backend` filterbar; die sortierbaren Felder je Ressource. Ergänzt auf
  [REST-Vertrag](../konzepte/rest-vertrag.md).
- **W-03:** Das Fehlerbeispiel zeigte `errors[]` bei 404, wie Kapitel 11 vor dessen Korrektur.
- **W-04:** Im `POST /chart/data`-Beispiel lagen `from_dttm`/`to_dttm` ein Jahr vor dem Intervall,
  das „Last year“ am 2026-06-30 ergibt.

Beide sind in der Referenz korrigiert (Commit `f1a214e`), siehe
[Widersprüche](../analysen/widersprueche.md).

## Betroffene Wiki-Seiten

[REST-Vertrag](../konzepte/rest-vertrag.md), [Widersprüche](../analysen/widersprueche.md)
