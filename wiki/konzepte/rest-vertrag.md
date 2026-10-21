---
typ: konzept
quellen:
  - docs/developer-guide/11-backend-anbindung.md
  - docs/developer-guide/referenz/rest-api.md
  - docs/backend-handbuch/01-ueberblick.md
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/web/ApiExceptionHandler.java
  - backend/quasar-dashboard-backend/src/test/java/de/jentsch/quasardashboard/ListApiTest.java
aktualisiert: 2026-10-21
tags: [rest, vertrag, api]
---

# REST-Vertrag

Die einzige Verbindung zwischen Frontend und Backend: eine Superset-ähnliche JSON-API unter
`/api/v1`. Das [Mock-Backend](../entitaeten/mock-backend.md) definiert sie, das
[Spring-Boot-Backend](../entitaeten/spring-boot-backend.md) setzt sie um. Die vollständige Referenz
steht in [referenz/rest-api.md](../../docs/developer-guide/referenz/rest-api.md).

## Ressourcen

| Ressource   | Endpunkte (Auswahl)                                                                                                  | Schreibbar |
| ----------- | -------------------------------------------------------------------------------------------------------------------- | ---------- |
| Datenbanken | `GET /database/`, `GET /database/{id}`                                                                               | nein       |
| Datasets    | `GET /dataset/`, `GET /dataset/{id}`, `GET /dataset/{id}/column/{name}/values`                                       | nein       |
| Charts      | `GET/POST /chart/`, `GET/PUT/DELETE /chart/{id}`, `GET /chart/{id}/data`                                             | ja         |
| Chart-Daten | `POST /chart/data` (`QueryContext` → `QueryResult[]`, JSON oder CSV)                                                 | –          |
| Dashboards  | `GET/POST /dashboard/`, `GET /dashboard/{id_or_slug}`, `PUT/DELETE /dashboard/{id}`, `GET …/charts`, `PUT …/filters` | ja         |

Datenbanken und Datasets sind über REST nur lesbar, wie bei Superset (BE-16). Eine Host-Anwendung
registriert sie im Code oder per Migration.

## Listen

Listen nehmen URL-kodiertes JSON im Parameter `q` (Superset nutzt Rison):
`{"filters":[{"col","opr","value"}],"order_column","order_direction","page","page_size"}`.
Operatoren `eq`, `neq`, `ct`, `sw`, `gt`, `lt`, `in`; `ct`/`sw` ignorieren Groß-/Kleinschreibung,
Text sortiert ohne Beachtung der Schreibung, `NULL` zuletzt, Gleichstände nach `id`. `page_size`
höchstens 100. Antwort: `{"count", "ids", "result"}`
([ListApiTest](../../backend/quasar-dashboard-backend/src/test/java/de/jentsch/quasardashboard/ListApiTest.java)).

## Fehler

| Status | Wann                                  | Körper                                                 |
| ------ | ------------------------------------- | ------------------------------------------------------ |
| 400    | ungültiger Body oder Parameter        | `{"message": "…"}` oder `{"message": {"feld": ["…"]}}` |
| 404    | Ressource fehlt                       | `{"message": "Chart not found"}`                       |
| 409    | Slug eines Dashboards schon vergeben  | `{"message": {"slug": ["Slug already exists."]}}`      |
| 422    | semantisch ungültige Abfrage          | Fehler mit `error_type`, z. B. `INVALID_COLUMN_ERROR`  |
| 500    | Datenbankfehler / unerwarteter Fehler | `GENERIC_DB_ENGINE_ERROR` / `GENERIC_BACKEND_ERROR`    |

Das Fehlerformat gilt nur für die eigenen Controller (BE-17). Ein Fehler, der kein
`RuntimeException` ist (etwa `NoClassDefFoundError`), erreicht die Fehlerbehandlung nicht und
erscheint als Spring-Standardantwort `{"timestamp","status","error","path"}`, siehe
[Entwicklungsumgebung](entwicklungsumgebung.md#jar-datei-im-laufenden-betrieb-ersetzt).

## Siehe auch

- [Query-Engine](query-engine.md)
- [Dashboard-Layout](dashboard-layout.md)
- [Native Filter](native-filter.md)
- [Superset](../entitaeten/superset.md)
