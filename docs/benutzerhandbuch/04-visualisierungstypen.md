# 4. Visualisierungstypen

Die Demo kennt acht Visualisierungstypen. Dieses Kapitel beschreibt je Typ, wofür er sich eignet,
welche Felder Pflicht sind, welche Optionen es gibt und wie der mitgelieferte Beispiel-Chart
eingestellt ist. Alle Beispiele stammen aus dem Dataset `sales` und lassen sich unter **Charts**
öffnen.

## Welcher Typ für welche Frage?

| Ihre Frage                                                  | Typ                                                | Beispiel-Chart                         |
| ----------------------------------------------------------- | -------------------------------------------------- | -------------------------------------- |
| Wie lauten die genauen Zahlen?                              | [Tabelle](#tabelle)                                | Revenue by Country                     |
| Wie steht eine Kennzahl, und wohin geht der Trend?          | [Big Number](#big-number)                          | Total Revenue                          |
| Wie verhalten sich Kategorien zueinander?                   | [Balkendiagramm](#balkendiagramm)                  | Revenue by Region                      |
| Wie entwickelt sich etwas über die Zeit?                    | [Linien-/Flächendiagramm](#linien-flächendiagramm) | Monthly Revenue by Region              |
| Wie verteilt sich ein Ganzes auf Teile?                     | [Torte / Donut](#torte--donut)                     | Revenue Share by Product Line          |
| Hängen zwei Kennzahlen zusammen?                            | [Streudiagramm](#streudiagramm)                    | Quantity vs. Revenue per Country       |
| Wo sind die Schwerpunkte in einer Kreuzung zweier Merkmale? | [Heatmap](#heatmap)                                | Revenue Heatmap: Region × Product Line |
| Kreuztabelle mit Summen wie in einer Tabellenkalkulation    | [Pivot-Tabelle](#pivot-tabelle)                    | Revenue Pivot: Region × Channel        |

Felder, die alle Typen gemeinsam haben (Zeitspalte, Zeitbereich, Filter, Farbschema, Zahlen- und
Datumsformat), erklärt [Kapitel 3](03-chart-builder.md). Sie werden hier nicht wiederholt.

---

## Tabelle

![Tabelle Revenue by Country](bilder/viz-table.png)

Zeigt die Ergebnisse als Tabelle mit Blättern, Sortierung per Klick auf den Spaltenkopf, optionaler
Summenzeile und farbiger Hervorhebung.

**Reiter Daten – Abfrage**

| Feld                          | Bedeutung                                                                                                                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Abfragemodus \***           | **Aggregiert**: gruppieren und rechnen (Dimensionen + Metriken). **Rohdaten**: einzelne Zeilen ohne Berechnung.                                                                    |
| **Dimensionen**               | (Aggregiert) Spalten, nach denen gruppiert wird; eine Zeile je Wertkombination                                                                                                     |
| **Metriken \***               | (Aggregiert) mindestens eine                                                                                                                                                       |
| **Spalten \***                | (Rohdaten) die anzuzeigenden Spalten, mindestens eine                                                                                                                              |
| **Sortierung**                | Reihenfolge der Zeilen                                                                                                                                                             |
| **Zeilenlimit**               | höchstens so viele Zeilen (10 … 50.000, Standard 10.000)                                                                                                                           |
| **Serverseitige Paginierung** | lädt immer nur die aktuelle Seite. Für sehr große Ergebnisse; Sortieren per Spaltenkopf ist dann nicht möglich. Beim automatischen Aktualisieren bleibt die aktuelle Seite stehen. |

**Reiter Anpassen**

| Feld                       | Bedeutung                                                                                                                    |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Seitengröße**            | Zeilen je Seite: Alle, 10, 25 (Standard), 50, 100                                                                            |
| **Spaltenbreite (px)**     | feste Breite aller Spalten (40 – 600); leer = automatisch                                                                    |
| **Summenzeile anzeigen**   | (Aggregiert) Zeile **Summe** am Ende. Die Summen werden korrekt neu berechnet – auch für Durchschnitte.                      |
| **Zahlenformat je Metrik** | (Aggregiert) eigenes Format pro Metrik, z. B. Anzahl ohne, Umsatz mit Nachkommastellen                                       |
| **Bedingte Formatierung**  | Regeln wie „Total revenue > 400.000 → grün“. Operatoren `>`, `<`, `>=`, `<=`, `==`; die Textfarbe passt sich automatisch an. |

**Beispiel „Revenue by Country“:** Aggregiert, Dimensionen `region`, `country`, Metriken **Count**
und **Total revenue**, Zeilenlimit 1.000, Seitengröße 10, Summenzeile an, bedingte Formatierung:
Total revenue > 400.000 grün. Ergebnis: 15 Zeilen (ein Land je Zeile), die beiden AMER-Länder grün.

> **Rohdaten-Modus:** Gut, um Einzelfälle zu finden, z. B. alle Retouren über 2.000 €: Spalten
> `order_id`, `order_date`, `country`, `revenue`; Filter `is_returned` ist wahr und `revenue` > 2000;
> Sortierung `revenue` absteigend.

---

## Big Number

![Big Number Total Revenue](bilder/viz-big_number.png)

Eine einzelne große Kennzahl. Mit Trend zeigt sie den **Wert der letzten Periode**, die Veränderung
gegenüber einer früheren Periode und eine Verlaufslinie (Sparkline).

**Reiter Daten**

| Feld                   | Bedeutung                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------ |
| **Metrik \***          | genau eine                                                                                       |
| **Trend anzeigen**     | an: Verlauf nach Zeit; aus: eine einzige Zahl über den gesamten Zeitbereich                      |
| **Zeitspalte \***      | (mit Trend) die Zeitachse                                                                        |
| **Time Grain \***      | (mit Trend) Periodenlänge, Standard **Tag**                                                      |
| **Vergleichsperioden** | (mit Trend) mit welcher Periode verglichen wird: 1 = Vorperiode, 12 bei Monaten = Vorjahresmonat |

Gibt es mehr Perioden als das Zeilenlimit (z. B. Minuten über ein Jahr), lädt die Big Number die
**neuesten** Perioden. Die große Zahl ist also immer die jüngste Periode; die Sparkline beginnt dann
später.

**Reiter Anpassen:** **Untertitel** (Text unter der Zahl), **Sparkline anzeigen**, **Erhöhung ist
gut** (aus: ein Anstieg wird rot statt grün dargestellt, z. B. bei Kosten oder Retouren).

**Beispiel „Total Revenue“:** Metrik **Total revenue**, Trend an, Time Grain **Monat**,
Vergleichsperioden 1, Format `1.234,56 €`. Die große Zahl ist der Umsatz **im Juni 2026**
(247.055,61 €), daneben +11,7 % gegenüber Mai 2026.

> **Häufiges Missverständnis:** Trotz des Namens „Total Revenue“ zeigt der Chart nicht den
> Gesamtumsatz aller Zeiten, sondern den der **letzten** Periode. Für eine Gesamtsumme schalten Sie
> **Trend anzeigen** aus.
>
> **Letzte Periode unvollständig?** Liegt „heute“ mitten in einer Periode, ist die letzte Periode
> noch nicht vollständig, und der Vergleich fällt zu niedrig aus. Begrenzen Sie dann den Zeitbereich
> auf abgeschlossene Perioden, z. B. Erweitert: Ende `2026-06-01`.

---

## Balkendiagramm

![Balkendiagramm Revenue by Region](bilder/viz-bar.png)

Vergleicht Werte zwischen Kategorien oder Zeiträumen.

**Reiter Daten**

| Feld                                       | Bedeutung                                                              |
| ------------------------------------------ | ---------------------------------------------------------------------- |
| **X-Achse \***                             | Kategorien (z. B. `region`) oder eine Zeitspalte (dann mit Time Grain) |
| **Metriken \***                            | eine oder mehrere; mehrere ergeben Balkengruppen                       |
| **Dimension für Serien**                   | unterteilt jede Kategorie, z. B. nach `channel`                        |
| **Sortierung**                             | z. B. Total revenue absteigend für eine Rangfolge                      |
| **Serienlimit (Top N)**, **sortiert nach** | (mit Serien) nur die N größten Serien                                  |
| **Zeilenlimit**                            | Obergrenze der Ergebniszeilen                                          |

**Reiter Anpassen**

| Feld                 | Optionen                                                                    |
| -------------------- | --------------------------------------------------------------------------- |
| **Orientierung**     | Vertikal (Säulen) oder Horizontal (Balken – gut bei langen Namen)           |
| **Stapeln**          | Aus (nebeneinander), Gestapelt (übereinander), 100 % (Anteile je Kategorie) |
| **Werte anzeigen**   | Zahl an jedem Balken                                                        |
| **Titel X-/Y-Achse** | Achsenbeschriftung                                                          |
| **Zoom**             | Schieberegler unter der Achse, um einen Ausschnitt zu vergrößern            |
| Legende              | an/aus, Position                                                            |

**Beispiel „Revenue by Region“:** X-Achse `region`, Metrik **Total revenue**, Sortierung Total
revenue absteigend. Ergebnis: EMEA vor AMER vor APAC vor LATAM.

**Beispiel „Bounce Rate by Page“** (Dataset `web_traffic`): X-Achse `page`, Metrik **Avg. bounce
rate**, Orientierung horizontal.

> **Mehrere Metriken mit Serie:** Wählen Sie z. B. die Metriken **Count** und **Total revenue** und
> Serie `channel`, heißen die Serien „Online · Count“, „Online · Total revenue“ usw.

---

## Linien-/Flächendiagramm

![Liniendiagramm Monthly Revenue by Region](bilder/viz-line.png)

Zeigt Verläufe, meistens über die Zeit.

**Reiter Daten:** wie beim [Balkendiagramm](#balkendiagramm). Als X-Achse dient meist die Zeitspalte;
dann erscheint **Time Grain** (Tag, Woche, Monat …), und die Punkte werden zeitlich sortiert.

**Reiter Anpassen**

| Feld                       | Optionen                                                                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------- |
| **Serientyp**              | Linie, Glatt (geschwungen), Stufe (Treppenkurve)                                                   |
| **Fläche füllen**          | Fläche unter der Linie einfärben                                                                   |
| **Stapeln**                | Aus, Gestapelt, 100 % – gestapelte Flächen zeigen Summen und Anteile                               |
| **Marker**                 | Punkte an jedem Datenpunkt                                                                         |
| **Null-Werte**             | Was bei fehlenden Werten passiert: **Lücke** (Linie unterbrochen), **Null** (als 0), **Verbinden** |
| Achsentitel, Zoom, Legende | wie beim Balkendiagramm                                                                            |

**Beispiel „Monthly Revenue by Region“:** X-Achse `order_date`, Time Grain **Monat**, Metrik
`SUM(revenue)`, Serie `region`. Eine Linie je Region über 25 Monate.

**Beispiel „Daily Visits by Device“** (Dataset `web_traffic`): X-Achse `ts`, Time Grain **Tag**,
Metrik **Total visits**, Serie `device`, gestapelt – die Gesamthöhe ist die Summe aller Geräte.

> **Tipp:** Der erste und der letzte Punkt einer Zeitreihe sind oft unvollständige Perioden (z. B.
> Juni 2024 enthält nur einen Tag). Ein Zeitbereich auf ganze Perioden glättet den Rand.

---

## Torte / Donut

![Donut Revenue Share by Product Line](bilder/viz-pie.png)

Zeigt Anteile an einem Ganzen. Geeignet für **wenige** Teile (bis etwa 7).

**Reiter Daten**

| Feld                     | Bedeutung                                                                              |
| ------------------------ | -------------------------------------------------------------------------------------- |
| **Dimensionen \***       | genau eine Spalte; ein Stück je Wert                                                   |
| **Metrik \***            | genau eine                                                                             |
| **Absteigend sortieren** | größtes Stück zuerst (Standard)                                                        |
| **Zeilenlimit**          | höchstens so viele Stücke (Standard 25); der Rest landet in **Sonstige** (siehe unten) |

**Reiter Anpassen**

| Feld                   | Optionen                                                                                                       |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Donut**              | Ring statt voller Kreis; **Innerer Radius (%)** bestimmt das Loch (0 – 90, Standard 40)                        |
| **Beschriftung**       | Name, Wert, Prozent, Name und Wert, Name und Prozent (Standard), Keine Beschriftung                            |
| **Rose-Typ**           | Aus, Radius, Fläche – die Stücke unterscheiden sich zusätzlich im Radius (Nightingale-Diagramm)                |
| **„Sonstige“ ab Rang** | fasst kleine Stücke ab diesem Rang zu **Sonstige** zusammen; 0 = aus. Beispiel 5: die vier größten + Sonstige. |
| Legende                | Standard rechts; bei schmalem Platz rückt sie automatisch nach unten                                           |

**Beispiel „Revenue Share by Product Line“:** Dimension `product_line`, Metrik **Total revenue**,
Donut mit innerem Radius 40 %, Beschriftung Name und Prozent.

**Mehr Werte als das Zeilenlimit:** Bei Summen und Anzahlen (z. B. **Total revenue**, **Count**)
fasst die Torte alle nicht geladenen Werte zu **Sonstige** zusammen. Die Prozente beziehen sich dann
auf das Ganze. Bei Durchschnitten, Minimum, Maximum und eindeutigen Anzahlen geht das nicht; dort
zeigt die Torte nur die geladenen Stücke, und die Prozente beziehen sich auf deren Summe.

---

## Streudiagramm

![Streudiagramm Quantity vs. Revenue per Country](bilder/viz-scatter.png)

Zeigt, ob zwei Kennzahlen zusammenhängen: ein Punkt je Entität, X und Y sind Metriken.

**Reiter Daten**

| Feld                     | Bedeutung                                                       |
| ------------------------ | --------------------------------------------------------------- |
| **X-Metrik \***          | Metrik für die waagrechte Achse                                 |
| **Y-Metrik \***          | Metrik für die senkrechte Achse (anderer Name als die X-Metrik) |
| **Entität \***           | ein Punkt je Wert dieser Spalte, z. B. `country`                |
| **Blasengröße**          | optionale dritte Metrik für die Punktgröße                      |
| **Dimension für Serien** | Farbe der Punkte, z. B. `region`                                |

**Reiter Anpassen:** **Logarithmische X-/Y-Achse** (bei sehr unterschiedlich großen Werten),
**Min./Max. Symbolgröße** (Größenbereich der Punkte), Achsentitel, Legende.

**Beispiel „Quantity vs. Revenue per Country“:** X-Metrik `SUM(quantity)`, Y-Metrik `SUM(revenue)`,
Entität `country`, Blasengröße **Count**, Serie `region`. Die Punkte liegen fast auf einer Geraden:
Mehr Menge bedeutet mehr Umsatz. Die zwei großen blauen Punkte rechts oben sind die USA und Kanada.

---

## Heatmap

![Heatmap Region × Product Line](bilder/viz-heatmap.png)

Färbt die Zellen einer Kreuzung aus zwei Dimensionen nach einer Metrik. Schwerpunkte und Lücken fallen
sofort auf.

**Reiter Daten:** **X-Achse \*** und **Y-Achse \*** (je eine Dimension), **Metrik \*** (genau eine),
Zeilenlimit.

**Reiter Anpassen**

| Feld                         | Optionen                                                                                                                                      |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Farbschema (sequenziell)** | Blautöne (Standard), Grüntöne, Rottöne, Orangetöne, Viridis                                                                                   |
| **Normalisierung**           | **Gesamte Heatmap**: dunkelste Zelle = größter Wert insgesamt. **Zeile (x)** bzw. **Spalte (y)**: Vergleich nur innerhalb einer Zeile/Spalte. |
| **Werte anzeigen**           | Zahl in jeder Zelle                                                                                                                           |
| Legende                      | Farbskala, Standard unten                                                                                                                     |

**Beispiel „Revenue Heatmap: Region × Product Line“:** X-Achse `product_line`, Y-Achse `region`,
Metrik **Total revenue**, Blautöne, Normalisierung über die gesamte Heatmap.

> **Wann welche Normalisierung?** „Gesamte Heatmap“ beantwortet „Wo ist am meisten los?“ – hier
> dominiert EMEA. „Zeile (x)“ bzw. „Spalte (y)“ beantworten „Welche Produktlinie ist _innerhalb jeder
> Region_ am stärksten?“, unabhängig von der Größe der Region.

---

## Pivot-Tabelle

![Pivot-Tabelle Region × Channel](bilder/viz-pivot_table.png)

Eine Kreuztabelle mit Zeilen- und Spaltenköpfen sowie Summen – wie eine Pivot-Tabelle in Excel.

**Reiter Daten**

| Feld            | Bedeutung                                                                                                                               |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Zeilen \***   | eine oder mehrere Dimensionen für die Zeilenköpfe (mehrere = verschachtelt)                                                             |
| **Spalten**     | null oder mehr Dimensionen für die Spaltenköpfe (nicht dieselben wie bei Zeilen; sonst meldet das Feld „… ist schon als Zeile gewählt“) |
| **Metriken \*** | eine oder mehrere                                                                                                                       |
| **Metriken in** | mehrere Metriken als zusätzliche **Spalten** (Standard) oder **Zeilen**                                                                 |

**Reiter Anpassen**

| Feld                                | Wirkung                                                 |
| ----------------------------------- | ------------------------------------------------------- |
| **Zeilensummen**, **Spaltensummen** | Spalte bzw. Zeile **Gesamt** (Standard an)              |
| **Zwischensummen (Zeilen/Spalten)** | Zwischensumme je Gruppe bei verschachtelten Dimensionen |
| **Heatmap-Färbung**                 | Zellen je Metrik nach Größe einfärben                   |

**Beispiel „Revenue Pivot: Region × Channel“:** Zeilen `region`, Spalten `channel`, Metrik **Total
revenue**, Format `1.234 €`. Die Spalte `∅` enthält die Positionen ohne Kanal.

> **Summen sind immer richtig:** Die Summen werden nicht aus den angezeigten Zellen addiert, sondern
> eigens berechnet. Bei Durchschnitten (z. B. **Avg. order value**) ist „Gesamt“ deshalb der echte
> Durchschnitt aller Zeilen – nicht der Durchschnitt der Durchschnitte.

---

## Markdown (nur in Dashboards)

In der Galerie erscheint auch **Markdown**, aber ausgegraut. Textblöcke sind keine Charts, sondern
Elemente eines Dashboards. Wie Sie sie anlegen, steht in
[Kapitel 6](06-dashboards.md#textblöcke-markdown).
