---
typ: quelle
quellen:
  - docs/backend-handbuch/13-implementierungsdetails.md
aktualisiert: 2026-10-21
tags: [backend, interna]
---

# Quelle: Backend-Handbuch, Kapitel 13 „Implementierungsdetails“

Wie das Java-Backend intern arbeitet: Verdrahtung, HTTP-Schicht, Validierung in zwei Stufen, der
Query-Compiler von innen, Ausführung und Wertabbildung, Ergebnis-Cache, Metadaten-Speicher, Listen,
schreibende Abläufe, Zeit, Dialekte, Spaltenwerte, Zustand und Feinheiten.

Datei:
[docs/backend-handbuch/13-implementierungsdetails.md](../../docs/backend-handbuch/13-implementierungsdetails.md)

## Kernaussagen

- **Kein Component Scanning:** alles entsteht über `@Bean`-Methoden der Auto-Konfiguration,
  Controller über `@Import`; die Klassen lassen sich ohne Spring testen.
- **HTTP-Schicht:** Bodies und IDs kommen als `String` an; der `Content-Type` ist egal, ungültige IDs
  ergeben 404, Listen sind mit und ohne Schrägstrich am Ende gemappt.
- **Zwei Validierungsstufen:** der Umschlag sammelt alle Feldfehler (400), eine Abfrage bricht beim
  ersten Fehler ab (422), auch bei strukturellen Fehlern im `QueryObject`.
- **Compiler:** der `Where`-Sammler hält Bedingungen, angewendete und abgelehnte Filter sowie die
  Zeitgrenzen; unmögliche Bedingungen werden `1=0`; Ergebnisnamen kommen aus der `Output`-Liste, nicht
  aus SQL-Aliasen.
- **Zustand** gibt es nur in drei Caches pro Instanz; mehrere Instanzen brauchen keine Abstimmung.
- **Feinheiten:** `JsonNodes` statt direkter Jackson-Zugriffe, `Sql` erlaubt `null`-Parameter,
  `QueryResult` mit `@JsonInclude(ALWAYS)`, kein `@Transactional`.

## Abgleich mit dem Code

- **Stimmt:** Dialekt-Erkennung (`postgres` als Teilstring, `H2` exakt), `@RequestMapping` mit
  Platzhalter, `@RestControllerAdvice(assignableTypes)` mit höchster Priorität, binäre Kollation nicht
  bei `==`/`!=`/`IN`, `QueryResult.cached()` behält `queried_dttm`, Spaltenwerte verpacken `filters` in
  ein `QueryObject`, Schema mit Fremdschlüsseln, Cascades und Indizes wie beschrieben.
- **W-05, veraltet:** 13.1 sagt, der `JsonMapper`-Ersatz laufe über `ObjectProvider.getIfAvailable`
  ohne Bedingungen. Seit Commit `409349c` sind es zwei bedingte Bean-Methoden; nur der
  Transaktionsmanager nutzt noch `ObjectProvider`.
- **W-05, ungenau:** Die Tabelle der Antwort-Hüllen in 13.2 nennt `{message, errors}` für „Alle
  Fehler“. Die Tabelle der Fehlerabbildung direkt darunter sagt richtig: `errors` nur bei 422 und 500.

Beides ist in Kapitel 13 korrigiert (Commit `971b64f`), siehe
[Widersprüche](../analysen/widersprueche.md).

## Betroffene Wiki-Seiten

[Metadaten-Speicher](../konzepte/metadaten-speicher.md) (neu),
[Spring-Boot-Backend](../entitaeten/spring-boot-backend.md),
[Query-Engine](../konzepte/query-engine.md), [REST-Vertrag](../konzepte/rest-vertrag.md),
[Ergebnis-Cache](../konzepte/ergebnis-cache.md), [Dashboard-Layout](../konzepte/dashboard-layout.md),
[Determinismus](../konzepte/determinismus.md), [Widersprüche](../analysen/widersprueche.md)
