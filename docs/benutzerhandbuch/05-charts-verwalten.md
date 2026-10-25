# 5. Charts verwalten

Navigation: **Charts**

Die Chart-Liste zeigt alle gespeicherten Charts – die zehn mitgelieferten und alle, die Sie selbst
anlegen.

![Liste der Charts](bilder/charts-liste.png)

## Suchen, filtern, sortieren

| Element                  | Funktion                                                          |
| ------------------------ | ----------------------------------------------------------------- |
| **Charts durchsuchen …** | Sucht im Namen (Teilwort genügt).                                 |
| **Visualisierung**       | Nur Charts eines Typs, z. B. alle Tabellen.                       |
| **Dataset**              | Nur Charts eines Datasets, z. B. alle aus `web_traffic`.          |
| Spaltenköpfe             | Sortieren nach Name, Visualisierung, Dataset oder Änderungsdatum. |
| **Neuer Chart**          | Öffnet den leeren Chart-Builder.                                  |

Suche und Filter lassen sich kombinieren. Die Liste ist anfangs nach **Geändert** sortiert, der
zuletzt geänderte Chart steht oben. Passt kein Chart, zeigt die Liste „Keine passenden Charts“;
**Zurücksetzen** leert Suche und Filter.

## Die Spalten

| Spalte             | Inhalt                                                                |
| ------------------ | --------------------------------------------------------------------- |
| **Name**           | Name des Charts (Klick öffnet den Builder), darunter die Beschreibung |
| **Visualisierung** | Typ mit Symbol                                                        |
| **Dataset**        | Datengrundlage                                                        |
| **Dashboards**     | In wie vielen Dashboards der Chart steckt                             |
| **Geändert**       | Zeitpunkt der letzten Änderung                                        |

## Aktionen je Chart

| Symbol           | Aktion              | Wirkung                                                                                       |
| ---------------- | ------------------- | --------------------------------------------------------------------------------------------- |
| Stift            | **Bearbeiten**      | Öffnet den Chart im Builder (wie ein Klick auf den Namen).                                    |
| Zwei Blätter     | **Duplizieren**     | Legt sofort eine Kopie „Kopie von &lt;Name&gt;“ an. Die Kopie gehört zu **keinem** Dashboard. |
| Pfeil nach unten | **CSV exportieren** | Lädt die Daten des Charts als CSV-Datei herunter (gespeicherte Einstellungen).                |
| Papierkorb (rot) | **Löschen**         | Fragt nach und löscht den Chart. Er verschwindet dabei **auch aus allen Dashboards**.         |

> **Löschen ist endgültig.** Prüfen Sie vorher die Spalte **Dashboards**. Steht dort eine Zahl
> größer 0, fehlt der Chart danach in diesen Dashboards. In der Demo hilft im Notfall nur
> [„Mock-Daten zurücksetzen“](01-erste-schritte.md#auslieferungszustand-wiederherstellen) bzw. mit
> Demo-Server ein Neustart des Servers – das setzt aber alles zurück.

## Die mitgelieferten Charts

| Chart                                  | Typ           | Dataset       | Dashboard      | Kurzbeschreibung                                       |
| -------------------------------------- | ------------- | ------------- | -------------- | ------------------------------------------------------ |
| Revenue by Region                      | Balken        | `sales`       | Sales Overview | Umsatz je Region, absteigend                           |
| Monthly Revenue by Region              | Linie         | `sales`       | Sales Overview | Umsatz je Monat, eine Linie je Region                  |
| Revenue Share by Product Line          | Torte / Donut | `sales`       | Sales Overview | Umsatzanteil der Produktlinien                         |
| Total Revenue                          | Big Number    | `sales`       | Sales Overview | Umsatz des letzten Monats mit Veränderung zum Vormonat |
| Revenue by Country                     | Tabelle       | `sales`       | Sales Overview | Positionen und Umsatz je Land, mit Summenzeile         |
| Quantity vs. Revenue per Country       | Streudiagramm | `sales`       | Sales Overview | Menge gegen Umsatz, ein Punkt je Land                  |
| Revenue Heatmap: Region × Product Line | Heatmap       | `sales`       | Sales Overview | Umsatz in der Kreuzung Region × Produktlinie           |
| Revenue Pivot: Region × Channel        | Pivot-Tabelle | `sales`       | Sales Overview | Umsatz Region × Kanal mit Summen                       |
| Daily Visits by Device                 | Linie         | `web_traffic` | Web Traffic    | Besuche je Tag, gestapelt nach Gerät                   |
| Bounce Rate by Page                    | Balken        | `web_traffic` | Web Traffic    | Absprungrate je Seite, horizontal                      |

Die genauen Einstellungen beschreibt [Kapitel 4](04-visualisierungstypen.md) beim jeweiligen Typ.

## Die Spielwiese

Navigation: **Spielwiese**

Die Spielwiese zeigt von jedem Visualisierungstyp den ersten gespeicherten Chart nebeneinander, mit
eigenen Schaltern für Dunkelmodus und Sprache. Sie eignet sich, um Typen zu vergleichen und die
Darstellung in hell/dunkel und Deutsch/Englisch zu prüfen. Bearbeiten lässt sich dort nichts.

## Typische Aufgaben

**Einen Chart als Vorlage für einen neuen verwenden**

1. In der Liste beim Vorlage-Chart auf **Duplizieren** klicken.
2. Die Kopie „Kopie von …“ öffnen, anpassen.
3. **Speichern** → im Dialog einen neuen Namen vergeben → **Speichern (überschreiben)**. (Es wird die
   Kopie überschrieben, nicht das Original.)

Alternativ im Builder das Original öffnen, ändern und **Als neuen Chart speichern**.

**Alle Charts eines Datasets finden:** Filter **Dataset** setzen.

**Herausfinden, wo ein Chart verwendet wird:** Die Spalte **Dashboards** zeigt die Anzahl. Welche es
sind, sehen Sie in den Dashboards selbst; im Bearbeitungsmodus markiert das Elemente-Panel bereits
enthaltene Charts mit „bereits im Dashboard“.
