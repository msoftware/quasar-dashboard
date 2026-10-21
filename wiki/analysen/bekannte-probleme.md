---
typ: analyse
quellen:
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/autoconfigure/QuasarDashboardAutoConfiguration.java
  - backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/service/DashboardService.java
aktualisiert: 2026-10-21
tags: [pflege, fehler, backend]
---

# Bekannte Probleme

Fehler und Schwächen, die bei der Arbeit gefunden wurden, mit Stand und Beleg. Erledigte Einträge
bleiben als Wissen stehen: Sie erklären, warum der Code so aussieht, wie er aussieht.

## Offen

### P-01 `JsonMapper`-Ersatz der Auto-Konfiguration startet nicht

- **Wo:** `QuasarDashboardAutoConfiguration.quasarDashboardJsonMapper`
  ([Datei](../../backend/quasar-dashboard-backend/src/main/java/de/jentsch/quasardashboard/autoconfigure/QuasarDashboardAutoConfiguration.java)).
- **Was:** Die Bean fragt per `ObjectProvider<JsonMapper>` nach dem `JsonMapper` der Anwendung und
  will sonst einen eigenen bauen. Hat die Anwendung keinen (keine Jackson-Auto-Konfiguration),
  findet der Provider nur die Bean selbst. Der Kontextstart scheitert mit „Requested bean is
  currently in creation“.
- **Auswirkung:** gering, Spring Boot bringt Jackson normalerweise mit. Der vorgesehene Ersatz greift
  aber nie.
- **Gefunden:** 2026-10-21 beim Ausbau der Tests (Gespräch; Commit `3cdddde` enthält deshalb keinen
  Test dafür).
- **Lösungsidee:** zwei Bean-Methoden mit demselben Bean-Namen: eine mit `@ConditionalOnBean(JsonMapper.class)`
  übernimmt den der Anwendung, eine mit `@ConditionalOnMissingBean(JsonMapper.class)` baut einen
  eigenen.

## Erledigt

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
