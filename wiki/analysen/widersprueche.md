---
typ: analyse
quellen:
  - docs/developer-guide/08-visualisierungen/eigenen-typ-erstellen.md
  - packages/dashboard/src/types/viz.ts
  - docs/backend-handbuch/13-implementierungsdetails.md
  - docs/DECISIONS.md
  - docs/developer-guide/02-architektur.md
  - docs/developer-guide/11-backend-anbindung.md
  - docs/developer-guide/referenz/rest-api.md
  - packages/dashboard/vite.config.ts
  - README.md
  - docs/manueller-testplan.md
  - package.json
aktualisiert: 2026-11-15
tags: [pflege, widersprueche]
---

# Widersprüche zwischen Quellen

Stellen, an denen sich Quellen widersprechen oder eine Quelle dem Code widerspricht. Das Wiki
korrigiert die Quellen nicht selbst, es hält den Befund fest, bis jemand ihn auflöst. Erledigte
Einträge wandern nach unten.

## Offen

_Keine._

## Erledigt

### W-08 README: `pnpm test` lief über mehr Pakete als beschrieben

| Quelle                                  | Aussage                                                                                                     |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| [README.md, „Scripts“](../../README.md) | (vor der Korrektur) `pnpm test`: „Unit tests (mock backend, library) and browser component tests (library)“ |
| [package.json](../../package.json)      | `pnpm -r test`, also jedes Workspace-Paket mit einem Skript `test`                                          |

**Befund:** Seit das Frontend von
[plain-spring-host](../entitaeten/plain-spring-host.md) zum Workspace gehört (2026-11-15), führt
`pnpm test` auch dessen 25 Unit-Tests aus. Die Zeile der README war unvollständig, nicht falsch.

**Aufgelöst:** am 2026-11-15 auf Wunsch des Menschen korrigiert; die Zeile nennt jetzt auch das
Frontend des Beispiels.

### W-07 README: Anzahl der Fälle im manuellen Testplan

| Quelle                                                                     | Aussage                                                     |
| -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| [README.md, „Further documents“](../../README.md)                          | (vor der Korrektur) manueller Testplan mit „433 test cases“ |
| [manueller-testplan.md, Tabelle am Ende](../../docs/manueller-testplan.md) | Summe **443**                                               |

**Befund:** Der Testplan selbst gilt; die README nannte eine andere Zahl. Geringe Bedeutung.
Gefunden beim Abgleich am 2026-11-15.

**Aufgelöst:** am 2026-11-15 auf Wunsch des Menschen korrigiert; die README nennt 443.

### W-06 „Eigenen Typ erstellen“: Typliste und Namensregel

| Stelle                                                                                         | Aussage                                                                              | Code bzw. Vertrag                                                                                                                                            |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Weg B, Schritt 1](../../docs/developer-guide/08-visualisierungen/eigenen-typ-erstellen.md)    | (vor der Korrektur) neuer eingebauter Typ: „zu `VizType` und `VIZ_TYPES` hinzufügen“ | `VizType` ist offen (`BuiltinVizType \| string`, ADR-024); eingebaute Namen stehen in `BuiltinVizType` ([viz.ts](../../packages/dashboard/src/types/viz.ts)) |
| [Weg A, Parametertyp](../../docs/developer-guide/08-visualisierungen/eigenen-typ-erstellen.md) | (vor der Korrektur) Kommentar: eigene Namen nach `^[a-z][a-z0-9_]*$`                 | Mock- und Java-Backend verlangen `^[a-z][a-z0-9_]{0,63}$`, also höchstens 64 Zeichen (ADR-024)                                                               |

**Befund:** Schritt 1 stammte aus der Zeit vor ADR-024, der Kommentar ließ die Längengrenze weg. Gefunden beim Ingest von Kapitel 8 am 2026-10-21.

**Aufgelöst:** Commit `fec7d55`. Schritt 1 nennt `BuiltinVizType` und `VIZ_TYPES` (mit dem Hinweis,
dass `VizType` offen ist), der Kommentar die Regel `^[a-z][a-z0-9_]{0,63}$`.

### W-05 Kapitel 13: `JsonMapper`-Ersatz veraltet, Antwort-Hüllen ungenau

| Stelle                                                                                 | Aussage                                                                                                      | Code                                                                                                              |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| [Kap. 13.1](../../docs/backend-handbuch/13-implementierungsdetails.md), „Fallbacks“    | `JsonMapper` und Transaktionsmanager „über `ObjectProvider.getIfAvailable(…)`, ohne zusätzliche Bedingungen“ | seit `409349c`: `JsonMapper` über zwei bedingte Bean-Methoden; nur der Transaktionsmanager nutzt `ObjectProvider` |
| [Kap. 13.2](../../docs/backend-handbuch/13-implementierungsdetails.md), Antwort-Hüllen | `Error`, `ErrorItem`: `{"message", "errors"}` für „Alle Fehler“                                              | `errors` nur bei 422 und 500 (`NON_NULL`); die Tabelle der Fehlerabbildung darunter stimmt                        |

**Befund:** 13.1 beschrieb den Stand vor dem Fix von P-01; 13.2 widersprach sich in zwei
Tabellen. Gefunden beim Ingest von Kapitel 13 am 2026-10-21.

**Aufgelöst:** Commit `971b64f`. 13.1 erklärt die zwei bedingten Bean-Methoden und warum ein
`ObjectProvider` dort nicht funktioniert; 13.2 nennt `errors` nur für 422 und 500.

### W-03 Referenz zeigt `errors[]` bei 404

| Quelle                                                                                                                                                                                                | Aussage                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [Referenz REST-API, Antwortformen](../../docs/developer-guide/referenz/rest-api.md)                                                                                                                   | (vor der Korrektur) Fehlerbeispiel `{"message": "Dashboard not found", "errors": [{…}]}` |
| [util.ts](../../packages/mock-backend/src/handlers/util.ts), [ApiExceptionHandler.java](../../backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/web/ApiExceptionHandler.java) | 404 liefert nur `{"message": "Dashboard not found"}`; `errors` nur bei 422 und 500       |

**Befund:** Derselbe Fehler wie W-02, an zweiter Stelle.

**Aufgelöst:** Commit `f1a214e`; die Referenz zeigt beide Körperformen und eine Spalte „Körper“ je
Status.

### W-04 Beispiel `POST /chart/data`: Zeitgrenzen passen nicht zu „Last year“

| Quelle                                                                         | Aussage                                                                                                                                                        |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Referenz REST-API, Beispiel](../../docs/developer-guide/referenz/rest-api.md) | (vor der Korrektur) `time_range: "Last year"`, `queried_dttm` 2026-06-30, aber `from_dttm` 1719705600000 (2024-06-30) und `to_dttm` 1751241600000 (2025-06-30) |
| [Zeitbereiche](../konzepte/zeitbereiche.md)                                    | „Last year“ mit „jetzt“ 2026-06-30 ist `[2025-06-30, 2026-06-30)`, also 1751241600000 bis 1782777600000                                                        |

**Befund:** Die Zeitgrenzen im Beispiel lagen ein Jahr zu früh. Die Referenz kennzeichnet die Werte
als „beispielhaft“, das Beispiel war aber in sich widersprüchlich. Geringe Bedeutung.

**Aufgelöst:** Commit `f1a214e`; `from_dttm`/`to_dttm` sind jetzt 1751241600000/1782777600000.

### W-02 Fehlerformat: wann gibt es `errors[]`?

| Quelle                                                                                                                                   | Aussage                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| [Entwicklerhandbuch, Kap. 11](../../docs/developer-guide/11-backend-anbindung.md)                                                        | (vor der Korrektur) Format `{message, errors}` für alle Fehler; Feldfehler (400/422) als Objekt in `message` |
| [util.ts](../../packages/mock-backend/src/handlers/util.ts) (Mock)                                                                       | 400, 404, 409: nur `message`; 422 und 500: `message` (String) plus `errors`                                  |
| [ApiExceptionHandler.java](../../backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/web/ApiExceptionHandler.java) | wie das Mock-Backend; `errors` fehlt bei 400/404/409 (`NON_NULL`)                                            |

**Befund:** Beide Backends stimmten überein, das Kapitel war ungenau. `errors` gibt es nur bei 422
und 500; Feldfehler als Objekt in `message` kommen bei 400 und 409 vor, nie bei 422.

**Aufgelöst:** Kapitel 11 korrigiert in Commit `ca82515`: beide Körperformen, eine Spalte „Körper“
je Status und die `error_type`-Werte. Gefunden beim Ingest von Kapitel 11 am 2026-10-21.

### W-01 `vue-echarts`: gebündelt oder extern?

| Quelle                                                                       | Aussage                                                                                          |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| [DECISIONS.md, ADR-021](../../docs/DECISIONS.md)                             | (vor der Korrektur) `vue-echarts`, `grid-layout-plus`, `markdown-it`, DOMPurify werden gebündelt |
| [Entwicklerhandbuch 2.9](../../docs/developer-guide/02-architektur.md)       | Peers und `vue-echarts` bleiben extern, der Rest wird gebündelt                                  |
| [packages/dashboard/vite.config.ts](../../packages/dashboard/vite.config.ts) | `vue-echarts` steht in `rollupOptions.external`                                                  |

**Befund:** Der Code bestätigte das Entwicklerhandbuch. ADR-021 war an dieser Stelle veraltet.
`vue-echarts` ist eine reguläre Abhängigkeit in `package.json`, wird also beim Host mitinstalliert.

**Aufgelöst:** ADR-021 korrigiert in Commit `409349c`; es nennt `vue-echarts` jetzt extern. Gefunden
beim ersten Ingest am 2026-10-21.

## Siehe auch

- [Bekannte Probleme](bekannte-probleme.md)
- [Dashboard-Bibliothek](../entitaeten/dashboard-bibliothek.md)
