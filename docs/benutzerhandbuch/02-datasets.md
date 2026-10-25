# 2. Datasets

Ein **Dataset** ist die Datengrundlage jedes Charts: eine Tabelle mit Spalten und optional
gespeicherten Metriken. In der Demo gibt es vier Datasets. Sie können sie ansehen, aber nicht
verändern.

## Die Dataset-Liste

Navigation: **Datasets**

![Liste der Datasets](bilder/datasets-liste.png)

| Element                    | Funktion                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------- |
| **Datasets durchsuchen …** | Sucht im Namen (Teilwort genügt, Groß-/Kleinschreibung egal).                      |
| **Datenbank**              | Zeigt nur Datasets einer Datenbank (`analytics` oder `warehouse`).                 |
| Spaltenköpfe               | Ein Klick sortiert nach dieser Spalte, ein zweiter Klick kehrt die Reihenfolge um. |
| **Name** (blau)            | Öffnet die Detailansicht des Datasets.                                             |
| Symbol in **Aktionen**     | Öffnet den Chart-Builder direkt mit diesem Dataset.                                |
| **Zeilen pro Seite**       | Anzahl der Einträge je Seite; die Pfeile blättern.                                 |

## Die Detailansicht

Ein Klick auf den Namen öffnet die Detailansicht. Links stehen die Spalten und Metriken, rechts die
Rohdaten.

![Detailansicht des Datasets sales](bilder/dataset-sales.png)

### Spalten

Jede Spalte zeigt ein Typ-Symbol, ihren Namen, den technischen Datentyp und Eigenschaften:

| Symbol   | Typ       | Beispiel                | Geeignet als                                  |
| -------- | --------- | ----------------------- | --------------------------------------------- |
| `#`      | Zahl      | `quantity`, `revenue`   | Metrik (Summe, Durchschnitt …), Filter, Achse |
| `ABC`    | Text      | `region`, `country`     | Dimension (Gruppierung), Filter               |
| Uhr      | Zeitpunkt | `order_date`, `ts`      | Zeitspalte, Zeitachse, Zeitbereichs-Filter    |
| Schalter | Ja/Nein   | `is_returned`, `remote` | Filter („ist wahr“), Dimension                |

| Eigenschaft     | Bedeutung                                                                                     |
| --------------- | --------------------------------------------------------------------------------------------- |
| **gruppierbar** | Die Spalte kann als Dimension dienen (Gruppierung, Achse, Serie). IDs sind es bewusst nicht.  |
| **filterbar**   | Die Spalte kann in Filtern verwendet werden.                                                  |
| **zeitlich**    | Die Spalte enthält Zeitpunkte und kann als Zeitspalte für Zeitbereiche dienen.                |
| **Zeitspalte**  | Die Standard-Zeitspalte des Datasets (gefüllt): auf sie beziehen sich Zeitbereich und Raster. |

### Metriken

Der Reiter **Metriken** zeigt die im Dataset **gespeicherten Metriken**: fertige Berechnungen mit
Namen, Formel (SQL-Ausdruck) und Zahlenformat.

![Gespeicherte Metriken des Datasets sales](bilder/dataset-sales-metriken.png)

Gespeicherte Metriken haben zwei Vorteile gegenüber selbst zusammengestellten:

- Sie haben einen lesbaren Namen („Total revenue“ statt `SUM(revenue)`).
- Sie bringen ein passendes **Zahlenformat** mit (z. B. Euro mit zwei Nachkommastellen). Charts
  übernehmen es automatisch, solange Sie kein eigenes Format wählen.

### Datenvorschau

Rechts sehen Sie die Rohdaten, 100 Zeilen je Seite. Über der Tabelle stehen die Gesamtzahl der
Zeilen und die Abfragezeit.

- **Filter hinzufügen** schränkt die Zeilen ein, z. B. `region` gleich `EMEA`. Mehrere Filter gelten
  gemeinsam (UND). Die Bedienung entspricht den [Filtern im Chart-Builder](03-chart-builder.md#filter).
- **Zeitbereich** schränkt auf eine Zeitspanne der Zeitspalte ein.
- **Chart aus Dataset erstellen** (oben rechts) öffnet den Chart-Builder mit diesem Dataset.

> **Tipp:** Nutzen Sie die Vorschau, um ein Gefühl für die Werte zu bekommen, bevor Sie einen Chart
> bauen: Welche Regionen gibt es? Wie sehen die Zeitstempel aus? Gibt es leere Werte?

---

## Die mitgelieferten Datasets

Alle Daten sind künstlich, aber realistisch verteilt und bei jedem Start identisch. „Heute“ ist in
der Demo der **30.06.2026** (siehe [Erste Schritte](01-erste-schritte.md#wichtig-zu-wissen-das-datum-heute)).

| Dataset                       | Datenbank · Schema | Zeilen | Zeitraum                            | Eine Zeile ist …                 |
| ----------------------------- | ------------------ | -----: | ----------------------------------- | -------------------------------- |
| [`sales`](#sales)             | analytics · public |  5.000 | 30.06.2024 – 29.06.2026             | eine Bestellposition             |
| [`web_traffic`](#web_traffic) | analytics · public | 32.400 | 01.04.2026 – 29.06.2026             | eine Stunde × Seite × Gerät      |
| [`employees`](#employees)     | analytics · hr     |    300 | Einstellungen 2015 – 2026           | ein Mitarbeiter                  |
| [`inventory`](#inventory)     | warehouse · main   |    240 | Nachlieferungen der letzten 60 Tage | ein Artikel (SKU) in einem Lager |

### `sales`

**Bestellungen der letzten zwei Jahre**, eine Zeile je Bestellposition. Das umfangreichste Dataset und
die Grundlage des Dashboards „Sales Overview“.

| Spalte         | Typ       | Inhalt                                                                                       |
| -------------- | --------- | -------------------------------------------------------------------------------------------- |
| `order_id`     | Zahl      | Bestellnummer 100001 – 105000 (nur filterbar, nicht gruppierbar)                             |
| `order_date`   | Zeitpunkt | Bestellzeitpunkt mit Uhrzeit; **Zeitspalte** des Datasets                                    |
| `region`       | Text      | Vertriebsregion: `EMEA`, `AMER`, `APAC`, `LATAM`                                             |
| `country`      | Text      | Land, passend zur Region (15 Länder, siehe unten)                                            |
| `product_line` | Text      | Produktlinie: `Classic Cars`, `Motorcycles`, `Planes`, `Ships`, `Trains`, `Trucks and Buses` |
| `channel`      | Text      | Vertriebskanal: `Online`, `Retail`, `Partner`; **45 Zeilen ohne Angabe** (angezeigt als `∅`) |
| `quantity`     | Zahl      | Menge, 1 – 20 Stück                                                                          |
| `unit_price`   | Zahl      | Stückpreis in €, 46,77 – 137,91                                                              |
| `revenue`      | Zahl      | Umsatz der Position in € = `quantity × unit_price` (47,04 – 2.747,00)                        |
| `is_returned`  | Ja/Nein   | Retoure ja/nein (279 von 5.000 Positionen, rund 6 %)                                         |

| Gespeicherte Metrik  | Formel         | Format       | Bedeutung                                 |
| -------------------- | -------------- | ------------ | ----------------------------------------- |
| **Count**            | `COUNT(*)`     | `1.234`      | Anzahl Bestellpositionen                  |
| **Total revenue**    | `SUM(revenue)` | `1.234,56 €` | Umsatzsumme                               |
| **Avg. order value** | `AVG(revenue)` | `1.234,56 €` | durchschnittlicher Umsatz **je Position** |

**Wertebereiche und Verteilung**

| Region | Länder                                        | Positionen |
| ------ | --------------------------------------------- | ---------: |
| EMEA   | Germany, France, United Kingdom, Spain, Italy |      1.680 |
| AMER   | United States, Canada                         |      1.545 |
| APAC   | Japan, Australia, India, Singapore            |      1.113 |
| LATAM  | Brazil, Mexico, Argentina, Chile              |        662 |

- **Gesamtumsatz:** 4.603.919,88 € (alle Zeilen, Retouren eingeschlossen).
- **Kanäle:** Online 2.505, Retail 1.757, Partner 693, ohne Angabe 45 Positionen.
- **Produktlinien:** ungefähr gleich häufig (796 – 876 Positionen). Die Preise unterscheiden sich:
  Classic Cars sind am teuersten, Trains am günstigsten.
- **Wachstum:** Die Zahl der Bestellungen steigt über die Zeit, von etwa 100 – 200 pro Monat im Jahr
  2024 auf etwa 240 – 260 pro Monat Mitte 2026. Juni 2024 enthält nur den 30.06. (2 Positionen).
- **Länder mit den meisten Positionen:** United States (789) und Canada (756), weil AMER nur zwei
  Länder hat.

> **Achtung beim Durchschnitt:** „Avg. order value“ ist der Durchschnitt **je Bestellposition**
> (Zeile), nicht je Bestellung. Retouren sind in allen Metriken enthalten; schließen Sie sie bei
> Bedarf mit dem Filter `is_returned` „ist falsch“ aus.

**Gute erste Charts:** Umsatz je Region (Balken), Umsatz je Monat (Linie), Anteil der Produktlinien
(Torte), Region × Kanal (Pivot-Tabelle).

### `web_traffic`

**Besuche einer Website**, stündlich je Seite und Gerät über 90 Tage. Grundlage des Dashboards
„Web Traffic“.

| Spalte        | Typ       | Inhalt                                                                |
| ------------- | --------- | --------------------------------------------------------------------- |
| `ts`          | Zeitpunkt | Beginn der Stunde, 01.04.2026 0:00 – 29.06.2026 23:00; **Zeitspalte** |
| `page`        | Text      | Seite: `/home`, `/products`, `/pricing`, `/blog`, `/contact`          |
| `device`      | Text      | Gerät: `desktop`, `mobile`, `tablet`                                  |
| `visits`      | Zahl      | Besuche in dieser Stunde, 0 – 144                                     |
| `bounce_rate` | Zahl      | Absprungrate als Anteil 0 – 1 (0,05 – 0,77)                           |

| Gespeicherte Metrik  | Formel             | Format   | Bedeutung             |
| -------------------- | ------------------ | -------- | --------------------- |
| **Total visits**     | `SUM(visits)`      | `1.234`  | Summe der Besuche     |
| **Avg. bounce rate** | `AVG(bounce_rate)` | `38,0 %` | mittlere Absprungrate |

**Wertebereiche und Muster**

- **Umfang:** 2.160 Stunden × 5 Seiten × 3 Geräte = 32.400 Zeilen, insgesamt 615.315 Besuche.
- **Seiten:** `/home` hat die meisten Besuche (230.545), `/contact` die wenigsten (29.042).
- **Geräte:** desktop 307.428, mobile 246.285, tablet 61.602 Besuche.
- **Tagesrhythmus:** Die Besuche steigen ab dem Morgen und erreichen um die Mittagszeit (UTC) ihr
  Maximum; nachts sind sie niedrig. Am Wochenende gibt es rund 30 % weniger Besuche.
- **Absprungrate je Seite (Durchschnitt):** `/blog` 58 %, `/products` 42 %, `/home` 35 %,
  `/pricing` 30 %, `/contact` 25 %.

> **Tipp:** Wegen der vielen Zeilen lohnt sich hier ein **Time Grain**: Mit „Tag“ statt „Stunde“
> entstehen 90 statt 2.160 Punkte je Linie – das Diagramm wird ruhiger und lädt schneller.
>
> **Achtung:** „Avg. bounce rate“ ist ein einfacher Durchschnitt über alle Zeilen. Stunden mit wenigen
> Besuchen zählen dabei genauso viel wie Stunden mit vielen.

### `employees`

**Mitarbeiterstammdaten**, eine Zeile je Person.

| Spalte        | Typ     | Inhalt                                                                     |
| ------------- | ------- | -------------------------------------------------------------------------- |
| `employee_id` | Zahl    | Personalnummer 1001 – 1300 (nur filterbar)                                 |
| `department`  | Text    | Abteilung: `Engineering`, `Sales`, `Marketing`, `Finance`, `HR`, `Support` |
| `level`       | Text    | Stufe: `Junior`, `Mid`, `Senior`, `Lead`                                   |
| `salary`      | Zahl    | Jahresgehalt in €, 28.595 – 120.928                                        |
| `hire_date`   | Datum   | Einstellungsdatum, 27.01.2015 – 11.06.2026; **Zeitspalte**                 |
| `remote`      | Ja/Nein | Arbeitet remote (133 von 300)                                              |

| Gespeicherte Metrik | Formel        | Format     | Bedeutung           |
| ------------------- | ------------- | ---------- | ------------------- |
| **Headcount**       | `COUNT(*)`    | `1.234`    | Anzahl Personen     |
| **Avg. salary**     | `AVG(salary)` | `58.587 €` | Durchschnittsgehalt |

- **Abteilungen:** HR 62, Support 53, Engineering 50, Sales 47, Marketing 46, Finance 42 Personen.
- **Stufen:** Mid 103, Junior 87, Senior 71, Lead 39 Personen.
- **Gehälter** hängen von Abteilung (Engineering am höchsten, Support am niedrigsten) und Stufe ab
  (Lead ≈ 1,6 × Mid, Junior ≈ 0,75 × Mid).

> **Achtung beim Zeitbereich:** Die Zeitspalte ist das **Einstellungsdatum**. „Letztes Jahr“ zeigt
> also nur Personen, die im letzten Jahr eingestellt wurden – nicht alle, die im letzten Jahr
> beschäftigt waren. Für Auswertungen über alle Mitarbeitenden lassen Sie den Zeitbereich auf
> „Kein Filter“.

**Gute erste Charts:** Headcount je Abteilung (Balken), Durchschnittsgehalt Abteilung × Stufe
(Heatmap), Einstellungen je Jahr (Linie mit Time Grain „Jahr“), Anteil remote (Torte über `remote`).

### `inventory`

**Lagerbestand** je Artikel und Lager. Liegt in einer anderen Datenbank (`warehouse`) als die übrigen
Datasets.

| Spalte          | Typ       | Inhalt                                                        |
| --------------- | --------- | ------------------------------------------------------------- |
| `sku`           | Text      | Artikelnummer `SKU-0001` – `SKU-0060` (10 je Produktlinie)    |
| `product_line`  | Text      | Produktlinie, dieselben sechs Werte wie in `sales`            |
| `warehouse`     | Text      | Lager: `Berlin`, `Rotterdam`, `Singapore`, `Chicago`          |
| `stock`         | Zahl      | Bestand in Stück, 9 – 499                                     |
| `reorder_level` | Zahl      | Meldebestand, 20 – 80                                         |
| `unit_cost`     | Zahl      | Einkaufspreis je Stück in €, 27,63 – 72,57                    |
| `last_restock`  | Zeitpunkt | Letzte Nachlieferung, 30.04.2026 – 29.06.2026; **Zeitspalte** |

| Gespeicherte Metrik | Formel       | Format  | Bedeutung     |
| ------------------- | ------------ | ------- | ------------- |
| **Total stock**     | `SUM(stock)` | `1.234` | Gesamtbestand |

- **Umfang:** 60 Artikel × 4 Lager = 240 Zeilen, Gesamtbestand 65.064 Stück.
- **Unter Meldebestand:** 23 Zeilen haben einen Bestand unter dem Meldebestand.

> **Hinweis:** Einen Vergleich „Bestand unter Meldebestand“ (Spalte gegen Spalte) kann der Filter
> nicht ausdrücken; Filter vergleichen eine Spalte immer mit festen Werten. Mit einer Tabelle,
> sortiert nach `stock` aufsteigend, finden Sie die kritischen Artikel trotzdem schnell.

**Gute erste Charts:** Bestand je Lager und Produktlinie (Heatmap oder Pivot-Tabelle), Bestand je
Lager (Balken, gestapelt nach Produktlinie), Durchschnittlicher Einkaufspreis je Produktlinie.

---

## Datasets kombinieren?

Ein Chart verwendet immer **genau ein** Dataset. Verknüpfungen zwischen Datasets (z. B. Bestand aus
`inventory` neben Umsatz aus `sales`) gibt es nicht. Sie können aber Charts aus verschiedenen Datasets
auf **einem Dashboard** nebeneinander stellen. Dashboard-Filter auf eine gemeinsame Spalte
(z. B. `product_line`) wirken dann auf beide – siehe
[Filter](07-filter-aktualisierung-export.md#wann-wirkt-ein-filter-auf-einen-chart).
