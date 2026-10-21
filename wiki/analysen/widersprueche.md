---
typ: analyse
quellen:
  - docs/DECISIONS.md
  - docs/developer-guide/02-architektur.md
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
