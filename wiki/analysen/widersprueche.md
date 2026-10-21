---
typ: analyse
quellen:
  - docs/DECISIONS.md
  - docs/developer-guide/02-architektur.md
  - docs/developer-guide/11-backend-anbindung.md
  - packages/dashboard/vite.config.ts
aktualisiert: 2026-10-21
tags: [pflege, widersprueche]
---

# Widersprüche zwischen Quellen

Stellen, an denen sich Quellen widersprechen oder eine Quelle dem Code widerspricht. Das Wiki
korrigiert die Quellen nicht selbst, es hält den Befund fest, bis jemand ihn auflöst. Erledigte
Einträge wandern nach unten.

## Offen

_Keine._

## Erledigt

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
