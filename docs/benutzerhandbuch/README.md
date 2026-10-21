# Benutzerhandbuch der Demo-App

Dieses Handbuch erklärt die Bedienung der Demo-App von `@jentsch/quasar-dashboard`. Sie lernen, wie
Sie Daten erkunden, daraus Charts bauen und Charts zu Dashboards zusammenstellen. Programmierkenntnisse
sind nicht nötig.

> Für Entwicklerinnen und Entwickler, die die Bibliothek in eine eigene App einbauen, gibt es das
> [Entwicklerhandbuch](../developer-guide/README.md). Wer den mitgelieferten Server (das
> Spring-Boot-Backend) betreiben oder in ein eigenes Backend einbauen möchte, findet alles im
> [Backend-Handbuch](../backend-handbuch/README.md).

![Startseite der Demo-App](bilder/start.png)

## So hängt alles zusammen

```mermaid
flowchart LR
  ds[(Dataset<br/>Tabelle mit Spalten<br/>und Metriken)] --> cb[Chart-Builder<br/>Metriken, Dimensionen,<br/>Filter, Zeitbereich]
  cb -->|Speichern| ch[Chart<br/>gespeicherte Abfrage<br/>+ Darstellung]
  ch -->|Hinzufügen| db[Dashboard<br/>Raster aus Charts<br/>und Textblöcken]
  db -->|native Filter| ch
```

1. Ein **Dataset** ist eine Tabelle mit Daten, z. B. alle Bestellungen (`sales`).
2. Im **Chart-Builder** wählen Sie, _was_ berechnet wird (Metriken wie „Umsatz“), _wonach_
   gruppiert wird (Dimensionen wie „Region“) und _wie_ das Ergebnis aussieht (Balken, Linie, Tabelle …).
3. Ein gespeicherter **Chart** enthält diese Einstellungen. Er rechnet beim Anzeigen immer mit den
   aktuellen Daten.
4. Ein **Dashboard** ordnet mehrere Charts und Texte in einem Raster an. Filter des Dashboards wirken
   auf alle passenden Charts gleichzeitig.

## Inhalt

| Kapitel                                                                    | Darum geht es                                                                |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [1. Erste Schritte](01-erste-schritte.md)                                  | Demo starten (mit oder ohne Server), Oberfläche, Sprache, Daten zurücksetzen |
| [2. Datasets](02-datasets.md)                                              | Datasets finden und ansehen; die vier mitgelieferten Datasets im Detail      |
| [3. Chart-Builder](03-chart-builder.md)                                    | Aufbau, Metriken, Dimensionen, Filter, Zeitbereiche, Ausführen, Speichern    |
| [4. Visualisierungstypen](04-visualisierungstypen.md)                      | Alle acht Typen mit Einstellungen und Beispielen                             |
| [5. Charts verwalten](05-charts-verwalten.md)                              | Chart-Liste: suchen, öffnen, duplizieren, exportieren, löschen               |
| [6. Dashboards](06-dashboards.md)                                          | Ansehen, anlegen, bearbeiten, Layout, Textblöcke, Eigenschaften              |
| [7. Filter, Aktualisierung und Export](07-filter-aktualisierung-export.md) | Dashboard-Filter, Auto-Refresh, CSV-Export, Links teilen                     |
| [8. Schritt-für-Schritt-Anleitungen](08-anleitungen.md)                    | Vier vollständige Beispiele zum Nachklicken                                  |
| [9. Tipps, Formate und FAQ](09-tipps-und-faq.md)                           | Zeitbereich-Ausdrücke, Zahlenformate, Tastenkürzel, Problemlösungen          |

**Schnell zum Ziel:**

- _Ich will sofort etwas sehen:_ Öffnen Sie **Dashboards → Sales Overview**
  ([Kapitel 6](06-dashboards.md)).
- _Ich will meinen ersten Chart bauen:_ [Anleitung 1](08-anleitungen.md#anleitung-1-umsatz-je-region-als-balkendiagramm).
- _Ich will verstehen, welche Daten es gibt:_ [Kapitel 2](02-datasets.md#die-mitgelieferten-datasets).

## Begriffe

| Begriff                | Bedeutung                                                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Dataset**            | Eine abfragbare Tabelle mit Spalten. Zusätzlich kann es **gespeicherte Metriken** enthalten (fertige Berechnungen wie „Total revenue“). |
| **Spalte**             | Ein Feld des Datasets, z. B. `region` oder `order_date`. Spalten sind Text, Zahl, Zeitpunkt oder Ja/Nein.                               |
| **Metrik**             | Eine Zahl, die über viele Zeilen berechnet wird: Anzahl, Summe, Durchschnitt, Minimum, Maximum, Anzahl eindeutiger Werte.               |
| **Dimension**          | Eine Spalte, nach der gruppiert wird. „Umsatz _je Region_“: `region` ist die Dimension, „Umsatz“ die Metrik.                            |
| **Aggregat**           | Die Rechenart einer Metrik (`SUM` = Summe, `AVG` = Durchschnitt, `COUNT` = Anzahl …).                                                   |
| **Zeitspalte**         | Die Spalte mit Zeitpunkten, auf die sich ein Zeitbereich bezieht (bei `sales` das Bestelldatum `order_date`).                           |
| **Zeitbereich**        | Welche Zeitspanne berücksichtigt wird, z. B. „Letzter Monat“ oder „2026-01-01 : 2026-03-31“.                                            |
| **Time Grain**         | Die zeitliche Körnung beim Gruppieren nach Zeit: Tag, Woche, Monat, Quartal, Jahr …                                                     |
| **Visualisierungstyp** | Die Darstellungsart: Tabelle, Big Number, Balken, Linie, Torte, Streudiagramm, Heatmap, Pivot-Tabelle.                                  |
| **Chart**              | Eine gespeicherte Kombination aus Dataset, Visualisierungstyp und Einstellungen.                                                        |
| **Dashboard**          | Eine Seite mit mehreren Charts und Textblöcken in einem frei anordenbaren Raster.                                                       |
| **Nativer Filter**     | Ein Filter in der Filterleiste eines Dashboards, der auf mehrere Charts gleichzeitig wirkt.                                             |
| **∅**                  | Steht für einen leeren Wert (keine Angabe). Er wird immer zuletzt sortiert.                                                             |
