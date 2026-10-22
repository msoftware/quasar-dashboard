---
typ: quelle
quellen:
  - docs/backend-handbuch/14-architekturentscheidungen.md
aktualisiert: 2026-10-21
tags: [backend, entscheidungen]
---

# Quelle: Backend-Handbuch, Kapitel 14 „Architekturentscheidungen“

25 Entscheidungen BE-01 … BE-25 des Spring-Boot-Backends, jeweils mit Kontext, Entscheidung,
Alternativen und Konsequenzen. ADR-026 in `docs/DECISIONS.md` fasst sie zusammen.

Datei:
[docs/backend-handbuch/14-architekturentscheidungen.md](../../docs/backend-handbuch/14-architekturentscheidungen.md)

## Die Entscheidungen

| Nr.   | Entscheidung                                                     | Wiki-Seite                                                  |
| ----- | ---------------------------------------------------------------- | ----------------------------------------------------------- |
| BE-01 | Bibliothek mit Auto-Konfiguration statt eigenständigem Server    | [Spring-Boot-Backend](../entitaeten/spring-boot-backend.md) |
| BE-02 | Das Mock-Backend ist die Spezifikation                           | [Orakel-Tests](../konzepte/orakel-tests.md)                 |
| BE-03 | Abfragen als SQL statt im Speicher                               | [Query-Engine](../konzepte/query-engine.md)                 |
| BE-04 | `JdbcClient` statt JPA                                           | [Spring-Boot-Backend](../entitaeten/spring-boot-backend.md) |
| BE-05 | JSON-Dokumente als Text                                          | [Dashboard-Layout](../konzepte/dashboard-layout.md)         |
| BE-06 | Requests als `JsonNode` statt DTO-Binding                        | [REST-Vertrag](../konzepte/rest-vertrag.md)                 |
| BE-07 | Schmale Dialekt-Schnittstelle statt SQL-Bibliothek               | [Query-Engine](../konzepte/query-engine.md)                 |
| BE-08 | Binäre Sortierung von Text                                       | [Query-Engine](../konzepte/query-engine.md)                 |
| BE-09 | Gleichstände über die Gruppenschlüssel auflösen                  | [Query-Engine](../konzepte/query-engine.md)                 |
| BE-10 | Gespeicherte Metriken sind SQL der Zieldatenbank                 | [Query-Engine](../konzepte/query-engine.md)                 |
| BE-11 | Zeit als UTC-Wandzeit und Epoch-Millisekunden                    | [Determinismus](../konzepte/determinismus.md)               |
| BE-12 | Zahlen auf 15 signifikante Stellen runden                        | [Query-Engine](../konzepte/query-engine.md)                 |
| BE-13 | Eigener Ergebnis-Cache                                           | [Ergebnis-Cache](../konzepte/ergebnis-cache.md)             |
| BE-14 | Keine Sicherheitsschicht in der Bibliothek                       | [Spring-Boot-Backend](../entitaeten/spring-boot-backend.md) |
| BE-15 | Explizite Transaktionen                                          | [Spring-Boot-Backend](../entitaeten/spring-boot-backend.md) |
| BE-16 | Datasets nur über Code oder Migrationen                          | [REST-Vertrag](../konzepte/rest-vertrag.md)                 |
| BE-17 | Fehlerformat nur für eigene Controller                           | [REST-Vertrag](../konzepte/rest-vertrag.md)                 |
| BE-18 | Dashboard-Verknüpfungen als abgeleitete Tabelle                  | [Dashboard-Layout](../konzepte/dashboard-layout.md)         |
| BE-19 | Tests gegen H2 und ein eingebettetes PostgreSQL                  | [Teststrategie](../konzepte/teststrategie.md)               |
| BE-20 | Strenger Build (`-Xlint:all -Werror`, feste Zeitzone und Locale) | [Teststrategie](../konzepte/teststrategie.md)               |
| BE-21 | Beispielanwendung als eigener Build                              | [Reporting-Service](../entitaeten/reporting-service.md)     |
| BE-22 | Dev-Proxy statt CORS in der Entwicklung                          | [Entwicklungsumgebung](../konzepte/entwicklungsumgebung.md) |
| BE-23 | Optimistisches Sperren mit Versionsspalte                        | [REST-Vertrag](../konzepte/rest-vertrag.md)                 |
| BE-24 | Harte Grenzen für Abfragen                                       | [Query-Engine](../konzepte/query-engine.md)                 |
| BE-25 | Datenbankfehler nur mit Referenz                                 | [REST-Vertrag](../konzepte/rest-vertrag.md)                 |

## Kernaussagen

Der rote Faden: Das Backend ist eine **einbettbare Bibliothek**, die sich dem Mock-Backend als
Spezifikation unterordnet und dort, wo SQL die Referenz nicht nachbilden kann (Gleichstände,
Metrik-Ausdrücke), bewusst und dokumentiert abweicht.
