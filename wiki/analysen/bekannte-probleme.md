---
typ: analyse
quellen:
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/autoconfigure/QuasarDashboardAutoConfiguration.java
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/service/DashboardService.java
  - packages/mock-backend/src/engine/aggregate.ts
  - packages/mock-backend/src/engine/filters.ts
aktualisiert: 2026-10-21
tags: [pflege, fehler, backend]
---

# Bekannte Probleme

Fehler und Schwächen, die bei der Arbeit gefunden wurden, mit Stand und Beleg. Erledigte Einträge
bleiben als Wissen stehen: Sie erklären, warum der Code so aussieht, wie er aussieht.

## Offen

_Keine._

## Erledigt

### P-04 Series-Limit: Gleichstand im Rang wurde unterschiedlich aufgelöst

- **Wo:** Referenz `packages/mock-backend/src/engine/aggregate.ts` (Schritt 5) gegenüber Java
  `QueryCompiler` (Unterabfrage `qd_top`).
- **Was:** Hatten zwei Serien denselben Rangwert, behielt Java die mit dem kleineren Serienwert
  (`ORDER BY <rang> DESC NULLS LAST, 1 ASC NULLS LAST`). Die Referenz verglich dagegen den
  **JSON-Text** der Serienwerte (`compareValues(a.key, b.key)` mit `key = JSON.stringify([...])`),
  also Strings nach Codepoints.
- **Beleg:** Versuch mit der Referenz-Engine am 2026-10-21, `series_limit: 1`, gleicher `COUNT` je
  Serie:

  | Serienwerte          | Referenz behielt                  | Java behält |
  | -------------------- | --------------------------------- | ----------- |
  | Zahlen `9` und `10`  | `10`, weil `"[10]" < "[9]"`       | `9`         |
  | Texte `"A"`, `"A B"` | `"A B"`, weil Leerzeichen `<` `"` | `"A"`       |

  Bei Texten ohne solche Präfixfälle stimmten beide überein.

- **Auswirkung:** gering, nur bei exakt gleichem Rang an der Grenze des Limits. Die
  [Orakel-Tests](../konzepte/orakel-tests.md) enthielten keinen solchen Fall.
  [Backend-Handbuch 6.8](../../docs/backend-handbuch/06-query-engine.md) beschreibt das
  Java-Verhalten („bei Gleichstand gewinnt der kleinere Serienwert“).
- **Behoben:** Commit `ca4446d`. Die Referenz vergleicht die Serienwerte elementweise mit
  `compareNullable` (Werte statt Text, `NULL` zuletzt). Von 208 probeweise geprüften
  Series-Limit-Abfragen auf den Beispieldaten änderten sich 6, alle mit Zahlen als Serienwerten; die
  85 bestehenden Orakel-Fälle blieben gleich. Ein neuer Orakel-Fall und ein Unit-Test im Mock-Backend
  halten die Regel fest; ADR-008 und Kapitel 11 nennen sie.

### P-01 `JsonMapper`-Ersatz der Auto-Konfiguration startete nicht

- **Wo:** `QuasarDashboardAutoConfiguration`, Bean `quasarDashboardJsonMapper`
  ([Datei](../../backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/autoconfigure/QuasarDashboardAutoConfiguration.java)).
- **Was:** Die Bean fragte per `ObjectProvider<JsonMapper>` nach dem `JsonMapper` der Anwendung und
  wollte sonst einen eigenen bauen. Hat die Anwendung keinen (keine Jackson-Auto-Konfiguration),
  fand der Provider nur die Bean selbst. Der Kontextstart scheiterte mit „Requested bean is
  currently in creation“.
- **Auswirkung:** gering, Spring Boot bringt Jackson normalerweise mit. Der vorgesehene Ersatz griff
  aber nie.
- **Gefunden:** 2026-10-21 beim Ausbau der Tests (Gespräch; Commit `3cdddde` enthält deshalb keinen
  Test dafür).
- **Behoben:** Commit `409349c`. Zwei Bean-Methoden mit demselben Bean-Namen: eine mit
  `@ConditionalOnBean(JsonMapper.class)` übernimmt den `JsonMapper` der Anwendung, eine mit
  `@ConditionalOnMissingBean(JsonMapper.class)` baut einen eigenen. Eine eigene Bean
  `quasarDashboardJsonMapper` der Anwendung hat weiter Vorrang. `AutoConfigurationTest` prüft alle
  drei Fälle.

### P-02 Cache lief mit `fixed-now` nie ab

Der Ergebnis-Cache nutzte die fachliche Uhr. Mit `quasar-dashboard.fixed-now` stand sie still,
Einträge verschwanden nur über die LRU-Grenze. Behoben in `d57b631`: der Cache misst die TTL mit
`Clock.systemUTC()`. Siehe [Ergebnis-Cache](../konzepte/ergebnis-cache.md).

### P-03 Gleichzeitiger Slug-Konflikt ergab 500 statt 409

Die Slug-Prüfung läuft vor der Transaktion. Zwei gleichzeitige Anfragen mit demselben neuen Slug
bestanden beide, die zweite scheiterte am `UNIQUE`-Constraint mit 500. Behoben in `d57b631`:
`DashboardService.writing` fängt die `DuplicateKeyException`, prüft den Slug erneut und meldet 409.
Andere doppelte Schlüssel bleiben 500 (Test `DashboardSlugRaceTest`).

## Siehe auch

- [Widersprüche](widersprueche.md)
- [Spring-Boot-Backend](../entitaeten/spring-boot-backend.md)
