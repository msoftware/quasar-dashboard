---
typ: konzept
quellen:
  - docs/backend-handbuch/13-implementierungsdetails.md (13.2)
  - docs/developer-guide/11-backend-anbindung.md
  - docs/developer-guide/referenz/rest-api.md
  - packages/mock-backend/src/handlers
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/metadata
  - docs/backend-handbuch/01-ueberblick.md
  - packages/mock-backend/src/handlers/util.ts
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/web/ApiExceptionHandler.java
  - backend/quasar-dashboard-backend/src/test/java/de/jentsch/quasardashboard/ListApiTest.java
aktualisiert: 2026-10-21
tags: [rest, vertrag, api]
---

# REST-Vertrag

Die einzige Verbindung zwischen Frontend und Backend: eine Superset-ähnliche JSON-API unter
`/api/v1`. Das [Mock-Backend](../entitaeten/mock-backend.md) definiert sie, das
[Spring-Boot-Backend](../entitaeten/spring-boot-backend.md) setzt sie um. Wer ein eigenes Backend
baut, findet die Regeln in [Entwicklerhandbuch, Kap. 11](../../docs/developer-guide/11-backend-anbindung.md),
die vollständige Endpunktliste in [referenz/rest-api.md](../../docs/developer-guide/referenz/rest-api.md).
Die Abfragesemantik von `POST /chart/data` steht auf der Seite [Query-Engine](query-engine.md).

## Allgemeine Regeln

- Basis-URL `{baseUrl}{apiPrefix}`, Standard `/api/v1`; JSON als `application/json; charset=utf-8`.
- Keine Cookies, kein CSRF: der Client sendet mit `credentials: 'omit'`, Anmeldung läuft über Header
  (z. B. `Authorization`). Bei anderem Origin muss CORS diese Header erlauben.
- `params`, `position_json`, `json_metadata` und `query_context` sind **JSON-Objekte**, keine
  Strings (Superset nutzt Strings).
- Einzelobjekt: `{"id": 1, "result": {…}}`. POST und PUT liefern das **vollständige** Objekt zurück.
- Liste: `{"count": 42, "ids": […], "result": […]}`; `count` ist die Gesamtzahl vor der Paginierung.
- Zeitwerte in Abfrageergebnissen sind **Epoch-Millisekunden (UTC)**; `changed_on` ist ein
  ISO-String mit Millisekunden.

Quelle: [Kap. 11, Allgemeine Regeln](../../docs/developer-guide/11-backend-anbindung.md).

## Ressourcen

| Ressource   | Endpunkte                                                                                                            | Schreibbar |
| ----------- | -------------------------------------------------------------------------------------------------------------------- | ---------- |
| Datenbanken | `GET /database/`, `GET /database/{id}`                                                                               | nein       |
| Datasets    | `GET /dataset/`, `GET /dataset/{id}`, `GET /dataset/{id}/column/{name}/values`                                       | nein       |
| Charts      | `GET/POST /chart/`, `GET/PUT/DELETE /chart/{id}`, `GET /chart/{id}/data`                                             | ja         |
| Chart-Daten | `POST /chart/data` (`QueryContext` → `QueryResult[]`, JSON oder CSV)                                                 | –          |
| Dashboards  | `GET/POST /dashboard/`, `GET /dashboard/{id_or_slug}`, `PUT/DELETE /dashboard/{id}`, `GET …/charts`, `PUT …/filters` | ja         |

Datenbanken und Datasets sind über REST nur lesbar, wie bei Superset (BE-16). Eine Host-Anwendung
registriert sie im Code oder per Migration.

Request- und Antworttypen ([Referenz](../../docs/developer-guide/referenz/rest-api.md); die Typen stehen in
`packages/dashboard/src/types`):

| Endpunkt                                       | Request                                                | Antwort                                                      |
| ---------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------ |
| Listen (`GET /…/`)                             | `q`                                                    | `ListResponse<…>`, `count` vor Paginierung                   |
| Details (`GET /…/{id}`)                        | –                                                      | `SingleResponse<…>`                                          |
| `POST /chart/`, `POST /dashboard/`             | `ChartCreate`, `DashboardCreate`                       | **201** `SingleResponse<…>`                                  |
| `PUT /chart/{id}`, `PUT /dashboard/{id}`       | `Partial<ChartCreate>`, `Partial<DashboardCreate>`     | `SingleResponse<…>` (vollständig)                            |
| `DELETE /chart/{id}`, `DELETE /dashboard/{id}` | –                                                      | `{"message": "OK"}`                                          |
| `GET /dashboard/{idOrSlug}/charts`             | –                                                      | `{"result": Chart[]}`                                        |
| `GET /dataset/{id}/column/{col}/values`        | `search`, `limit` (1–10 000, Standard 1000), `filters` | `{"result", "count"}`, `count` vor dem Limit                 |
| `POST /chart/data`                             | `QueryContext`                                         | `ChartDataResponse` oder `text/csv`                          |
| `GET /chart/{id}/data?format=json\|csv`        | –                                                      | wie `POST /chart/data` mit dem gespeicherten `query_context` |

### Verhalten, das ein Backend einhalten muss

| Endpunkt                                   | Erwartung                                                                                                                                                                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /dataset/`                            | Einträge **ohne** `columns`/`metrics`, dafür mit `column_count`                                                                                                                                   |
| `GET /dataset/{id}/column/{col}/values`    | eindeutige Werte aufsteigend, ohne `null`; `search` (enthält, ohne Groß-/Kleinschreibung), `limit`, `filters` (JSON-Array von `QueryFilter`, für kaskadierende Filter); Antwort `{result, count}` |
| `POST /chart/` mit `dashboards: [id]`      | Chart anlegen **und** unten im Dashboard mit Standardgröße anfügen ([Dashboard-Layout](dashboard-layout.md))                                                                                      |
| `DELETE /chart/{id}`                       | Chart löschen und aus allen Dashboards entfernen                                                                                                                                                  |
| `GET /dashboard/{idOrSlug}` und `…/charts` | per ID **oder** Slug; der Client lädt beide parallel                                                                                                                                              |
| `PUT /dashboard/{id}`                      | vollständiges Layout, Metadaten und Eigenschaften                                                                                                                                                 |
| `PUT /dashboard/{id}/filters`              | ersetzt nur `native_filter_configuration` ([Native Filter](native-filter.md))                                                                                                                     |
| `DELETE /dashboard/{id}`                   | Dashboard löschen, Charts bleiben                                                                                                                                                                 |

Validierung: `slice_name` 1–250 Zeichen, `dashboard_title` 1–500, `slug` passt auf
`^[a-z0-9-]{1,255}$` und ist eindeutig (sonst 409).

### Robustheit der Schnittstelle (Java-Backend)

- Der `Content-Type` eines Bodys spielt keine Rolle, auch `text/plain` funktioniert (wie in der
  Referenz). Leere oder ungültige Bodys ergeben `400 "Request body must be valid JSON"`.
- IDs, die keine positive Ganzzahl sind (`/chart/abc`, `/chart/0`), ergeben **404**, nicht 400.
- Listen und Anlegen funktionieren mit und ohne Schrägstrich am Ende.

Quelle: [Backend-Handbuch 13.2](../../docs/backend-handbuch/13-implementierungsdetails.md).

## Listen

Listen nehmen URL-kodiertes JSON im Parameter `q` (Superset nutzt Rison):

```json
{
  "filters": [{ "col": "slice_name", "opr": "ct", "value": "revenue" }],
  "order_column": "changed_on",
  "order_direction": "desc",
  "page": 0,
  "page_size": 25
}
```

- Operatoren `eq`, `neq`, `ct`, `sw`, `gt`, `lt`, `in`; `ct`/`sw` ignorieren Groß-/Kleinschreibung.
- Text sortiert ohne Beachtung der Schreibung, `NULL` zuletzt, Gleichstände nach `id`.
- `page` beginnt bei 0, `page_size` höchstens 100
  ([ListApiTest](../../backend/quasar-dashboard-backend/src/test/java/de/jentsch/quasardashboard/ListApiTest.java)).

Filter- und sortierbare Felder, identisch in beiden Backends (Handler des Mock-Backends,
`*Repository.java`):

| Ressource     | filterbar                                       | sortierbar                                                                    | Standard                 |
| ------------- | ----------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------ |
| `/database/`  | `database_name`, `backend`, `id`                | `database_name`, `id`                                                         | –                        |
| `/dataset/`   | `table_name`, `schema`, `database` (ID), `id`   | `table_name`, `schema`, `database` (Name), `changed_on`, `column_count`, `id` | `table_name` aufsteigend |
| `/chart/`     | `slice_name`, `viz_type`, `datasource_id`, `id` | `slice_name`, `viz_type`, `datasource_id`, `changed_on`, `id`                 | `changed_on` absteigend  |
| `/dashboard/` | `dashboard_title`, `published`, `slug`, `id`    | `dashboard_title`, `changed_on`, `published`, `id`                            | `changed_on` absteigend  |

Die Referenz nennt `id` nicht, beide Backends erlauben es. Andere Spalten ergeben 400
(„is not filterable“ bzw. „is not sortable“). Vom Client tatsächlich genutzt werden nur: Datasets
`table_name` (`ct`) und `database` (`eq`), Charts `slice_name` (`ct`), `viz_type` (`eq`),
`datasource_id` (`eq`), Dashboards `dashboard_title` (`ct`) und `published` (`eq`).

## Fehler

| Status | Wann                                | Körper (beide Backends)                                                      | Anzeige im Client              |
| ------ | ----------------------------------- | ---------------------------------------------------------------------------- | ------------------------------ |
| 400    | ungültiges `q` oder ungültiger Body | `{"message": "…"}` oder Feldfehler `{"message": {"feld": ["…"]}}`            | Validierungsmeldung            |
| 404    | Ressource fehlt                     | `{"message": "Chart not found"}`                                             | „nicht gefunden“               |
| 409    | Slug schon vergeben                 | `{"message": {"slug": ["Slug already exists."]}}`                            | Konfliktmeldung                |
| 422    | semantisch ungültige Abfrage        | `{"message": "…", "errors": [{"message", "error_type", "level", "extra"}]}`  | Fehlerkarte mit Server-Meldung |
| 500    | Datenbank- oder unerwarteter Fehler | wie 422, `error_type` `GENERIC_DB_ENGINE_ERROR` bzw. `GENERIC_BACKEND_ERROR` | „Serverfehler (500)“ + Retry   |

Das Feld `errors` gibt es nur bei 422 und 500; Feldfehler als Objekt in `message` kommen bei 400 und
409 vor. Kapitel 11 beschreibt das seit Commit `ca82515` genauso
([Widersprüche, W-02](../analysen/widersprueche.md)). Belege:
[util.ts](../../packages/mock-backend/src/handlers/util.ts),
[ApiExceptionHandler.java](../../backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/web/ApiExceptionHandler.java).

Im Java-Backend gilt das Fehlerformat nur für die eigenen Controller (BE-17). Ein Fehler, der kein
`RuntimeException` ist (etwa `NoClassDefFoundError`), erreicht die Fehlerbehandlung nicht und
erscheint als Spring-Standardantwort `{"timestamp","status","error","path"}`, siehe
[Entwicklungsumgebung](entwicklungsumgebung.md#jar-datei-im-laufenden-betrieb-ersetzt).

## Möglichkeiten der Anbindung

| Szenario                         | Vorgehen                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------ |
| Java / Spring Boot               | fertige Bibliothek: [Spring-Boot-Backend](../entitaeten/spring-boot-backend.md)      |
| eigenes Backend (Node, Python …) | Vertrag umsetzen, Mock-Engine als Spezifikation und [Orakel](orakel-tests.md) nutzen |
| echtes Apache Superset           | Proxy, der übersetzt, siehe [Superset](../entitaeten/superset.md)                    |
| andere BI-API                    | Adapter-Backend, das auf diesen Vertrag abbildet                                     |
| Prototyp ohne Backend            | Mock-Backend im Browser                                                              |

## Siehe auch

- [Query-Engine](query-engine.md)
- [Dashboard-Layout](dashboard-layout.md)
- [Native Filter](native-filter.md)
- [Superset](../entitaeten/superset.md)
- [Quelle: Kap. 11](../quellen/entwicklerhandbuch-backend-anbindung.md)
- [Quelle: Referenz REST-API](../quellen/referenz-rest-api.md)
