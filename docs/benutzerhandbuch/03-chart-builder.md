# 3. Der Chart-Builder

Im Chart-Builder entsteht jeder Chart. Sie wählen ein Dataset, einen Visualisierungstyp und legen fest,
was berechnet und wie es dargestellt wird. Eine Vorschau zeigt das Ergebnis sofort.

**So öffnen Sie den Chart-Builder:**

| Weg                                                                            | Ergebnis                            |
| ------------------------------------------------------------------------------ | ----------------------------------- |
| Navigation **Chart-Builder**                                                   | neuer Chart, Dataset noch zu wählen |
| **Charts → Neuer Chart**                                                       | neuer Chart, Dataset noch zu wählen |
| **Datasets** → Aktions-Symbol einer Zeile oder **Chart aus Dataset erstellen** | neuer Chart mit diesem Dataset      |
| **Charts** → Name eines Charts oder Stift-Symbol                               | bestehenden Chart bearbeiten        |
| **Dashboard** → Chart-Menü ⋮ → **Im Builder öffnen**                           | bestehenden Chart bearbeiten        |

## Aufbau

![Chart-Builder mit einem Balkendiagramm](bilder/builder-balken.png)

Der Builder hat eine Kopfzeile und drei Spalten:

| Bereich                        | Inhalt                                                                                                               |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| **Kopfzeile**                  | Name des Charts (anklicken zum Ändern, bei neuen Charts „Unbenannter Chart“), **CSV exportieren**, **Speichern**     |
| **Links: Dataset**             | Auswahl des Datasets, Suche, Liste der **Metriken** und **Spalten** zum Hineinziehen in die Einstellungen            |
| **Mitte oben: Galerie**        | Die Visualisierungstypen als Kacheln; der gewählte ist hervorgehoben                                                 |
| **Mitte unten: Einstellungen** | Zwei Reiter: **Daten** (was berechnet wird) und **Anpassen** (wie es aussieht), jeweils in aufklappbaren Abschnitten |
| **Rechts: Vorschau**           | **Chart aktualisieren**, der Chart selbst und darunter die Reiter **Ergebnis**, **Query**, **Samples**               |

> **Kleine Bildschirme:** Unter etwa 1.024 px Breite stehen die drei Bereiche untereinander; die
> Vorschau ist über einen eigenen Reiter erreichbar.

## Der Ablauf in vier Schritten

```mermaid
flowchart LR
  a[1. Dataset wählen] --> b[2. Typ wählen]
  b --> c[3. Einstellungen<br/>Reiter Daten]
  c --> d[4. Chart aktualisieren]
  d -->|Darstellung anpassen| e[Reiter Anpassen]
  d --> f[Speichern]
  e --> f
```

### 1. Dataset wählen

Oben links im Feld **Dataset wählen** ein Dataset auswählen (die Liste ist durchsuchbar). Darunter
erscheinen seine Metriken und Spalten.

Wechseln Sie später das Dataset, behält der Builder alle Einstellungen, die auch im neuen Dataset
gültig sind. Einstellungen mit Spalten oder Metriken, die es dort nicht gibt, werden zurückgesetzt.
Ein Hinweis nennt sie: _„Dataset gewechselt – inkompatible Einstellungen wurden zurückgesetzt: …“_.

### 2. Visualisierungstyp wählen

Ein Klick auf eine Kachel der Galerie wechselt den Typ. Welche Typen es gibt und wofür sie sich
eignen, beschreibt [Kapitel 4](04-visualisierungstypen.md).

Beim Wechsel **übernimmt** der Builder, was passt: Metriken, Dimensionen, Filter, Zeitbereich und
Darstellungsoptionen. Beispiele:

- Von **Balken** (mehrere Metriken) zu **Big Number** (eine Metrik): Die erste Metrik wird übernommen.
- Von **Tabelle** mit den Dimensionen `region`, `country` zu **Balken**: `region` wird X-Achse,
  `country` Dimension für Serien. Spalten werden der Reihe nach auf die passenden Felder verteilt.
- Von **Balken** mit zwei Metriken zu **Streudiagramm**: Die erste Metrik wird X-Metrik, die zweite
  Y-Metrik.

Prüfen Sie nach einem Typwechsel kurz die Felder und klicken Sie dann auf **Chart aktualisieren**.

Die Kachel **Markdown** ist ausgegraut: Textblöcke gibt es nur in Dashboards
([Kapitel 6](06-dashboards.md#textblöcke-markdown)).

### 3. Einstellungen im Reiter „Daten“

Hier legen Sie fest, **was** berechnet wird. Welche Felder es gibt, hängt vom Typ ab; die
wichtigsten sind bei allen Typen gleich:

| Abschnitt   | Typische Felder                                                                                |
| ----------- | ---------------------------------------------------------------------------------------------- |
| **Abfrage** | Metriken, Dimensionen bzw. X-Achse, Dimension für Serien, Sortierung, Zeilenlimit, Serienlimit |
| **Zeit**    | Zeitspalte, Time Grain (nur bei zeitlicher Gruppierung), Zeitbereich                           |
| **Filter**  | Filter auf beliebige filterbare Spalten                                                        |

Pflichtfelder sind mit `*` markiert. Fehlt etwas oder ist etwas ungültig, steht der Grund rot unter
dem Feld, z. B. _„Mindestens einen Eintrag auswählen“_. Solange Fehler bestehen, ist **Chart
aktualisieren** gesperrt und die Vorschau zeigt _„Bitte zuerst die markierten Einstellungen
korrigieren.“_

![Neuer Chart: Die Metrik fehlt noch](bilder/builder-neu.png)

### 4. Chart aktualisieren

Ein Klick auf **Chart aktualisieren** (oder **Strg+Enter**, auch während Sie in einem Feld des
Chart-Builders tippen) fragt die Daten ab und zeichnet den Chart. In geöffneten Dialogen wie
**Speichern** löst Strg+Enter nichts aus.

Ändern Sie danach eine Einstellung im Reiter **Daten**, passt die Vorschau nicht mehr zu den
Einstellungen. Der Builder zeigt das deutlich: Der Chart wird blass, der Knopf gelb und ein Hinweis
erscheint.

![Veraltete Vorschau nach einer Änderung](bilder/builder-veraltet.png)

Änderungen im Reiter **Anpassen** (Farben, Beschriftungen, Legende …) wirken dagegen **sofort**, ohne
neue Abfrage.

> **Warum nicht automatisch?** Abfragen können bei großen Datenmengen dauern. Sie können deshalb
> mehrere Einstellungen ändern und erst dann einmal abfragen.

---

## Metriken

Eine Metrik ist eine berechnete Zahl. Sie erscheint als blauer Chip im Feld **Metriken** bzw.
**Metrik**.

| Aktion             | Bedienung                                                                                       |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| Hinzufügen         | **+ Metrik hinzufügen** – oder eine Metrik bzw. Spalte aus der linken Liste auf das Feld ziehen |
| Bearbeiten         | Auf den Namen des Chips klicken                                                                 |
| Entfernen          | Auf das × im Chip klicken                                                                       |
| Reihenfolge ändern | Chip ziehen, oder Chip fokussieren und **Alt+←** / **Alt+→** drücken                            |

Die Reihenfolge der Metriken bestimmt die Reihenfolge der Spalten in Tabellen und der Serien in
Diagrammen.

### Reiter „Einfach“: eigene Berechnung

![Metrik-Editor, Reiter Einfach](bilder/metrik-editor-einfach.png)

1. **Spalte** wählen – oder den Eintrag **COUNT(\*) – alle Zeilen**, um Zeilen zu zählen.
2. **Aggregat** wählen. Welche zur Auswahl stehen, hängt vom Spaltentyp ab:

| Aggregat         | Bedeutung                  | für Zahlen | für Text, Zeit, Ja/Nein |
| ---------------- | -------------------------- | :--------: | :---------------------: |
| `COUNT`          | Anzahl (Zeilen mit Wert)   |     ✓      |            ✓            |
| `COUNT_DISTINCT` | Anzahl verschiedener Werte |     ✓      |            ✓            |
| `SUM`            | Summe                      |     ✓      |                         |
| `AVG`            | Durchschnitt               |     ✓      |                         |
| `MIN` / `MAX`    | kleinster / größter Wert   |     ✓      |                         |

Vorbelegt ist bei Zahlen `SUM`, bei anderen Spalten `COUNT_DISTINCT`.

3. Optional eine **Bezeichnung** eingeben. Ohne Bezeichnung heißt die Metrik automatisch
   `AGGREGAT(spalte)`, z. B. `SUM(quantity)`. Die Bezeichnung erscheint in Legenden, Achsen und
   Tabellenköpfen.
4. **Speichern**.

Beispiele mit dem Dataset `sales`:

| Frage                                 | Spalte       | Aggregat         | Vorschlag Bezeichnung |
| ------------------------------------- | ------------ | ---------------- | --------------------- |
| Wie viele Stück wurden verkauft?      | `quantity`   | `SUM`            | Menge                 |
| Wie viele Länder haben bestellt?      | `country`    | `COUNT_DISTINCT` | Anzahl Länder         |
| Was war die größte Einzelposition?    | `revenue`    | `MAX`            | Größte Position       |
| Wie hoch ist der mittlere Stückpreis? | `unit_price` | `AVG`            | Ø Stückpreis          |
| Wie viele Positionen gibt es?         | COUNT(\*)    | –                | Positionen            |

### Reiter „Gespeichert“: fertige Metrik des Datasets

![Metrik-Editor, Reiter Gespeichert](bilder/metrik-editor-gespeichert.png)

Hier wählen Sie eine im Dataset hinterlegte Metrik, z. B. **Total revenue**. Gespeicherte Metriken
bringen Namen und Zahlenformat mit. Schneller geht es per Ziehen aus der Liste **Metriken** links.
Ohne Maus: Eintrag der linken Liste anklicken oder mit Tab ansteuern und Enter drücken; das Menü
bietet **Zu „…“ hinzufügen** für jedes passende Feld des Diagrammtyps.

> **Ziehen von Spalten:** Ziehen Sie eine **Spalte** auf ein Metrik-Feld, entsteht sofort eine
> Metrik: `SUM` bei Zahlenspalten, `COUNT_DISTINCT` bei allen anderen.

### Eindeutige Namen

Zwei Metriken eines Charts dürfen nicht denselben Namen haben – sonst wären die Ergebnisspalten nicht
unterscheidbar. Der Builder meldet dann _„Doppelte Bezeichnung …“_. Geben Sie einer der beiden
Metriken eine eigene Bezeichnung.

---

## Dimensionen, X-Achse und Serien

Dimensionen sind Spalten, nach denen gruppiert wird. Je nach Typ heißen die Felder unterschiedlich:

| Feld                     | Typen                        | Wirkung                                              |
| ------------------------ | ---------------------------- | ---------------------------------------------------- |
| **Dimensionen**          | Tabelle, Torte               | Eine Zeile bzw. ein Tortenstück je Wert(kombination) |
| **X-Achse**              | Balken, Linie, Heatmap       | Kategorien bzw. Zeitpunkte auf der waagrechten Achse |
| **Y-Achse**              | Heatmap                      | Kategorien auf der senkrechten Achse                 |
| **Dimension für Serien** | Balken, Linie, Streudiagramm | Eine eigene Farbe/Linie je Wert, z. B. je Kanal      |
| **Entität**              | Streudiagramm                | Ein Punkt je Wert, z. B. je Land                     |
| **Zeilen** / **Spalten** | Pivot-Tabelle                | Zeilen- und Spaltenköpfe der Kreuztabelle            |

Felder wählen Sie über die Auswahlliste oder durch Ziehen einer Spalte aus der linken Liste. Angeboten
werden nur **gruppierbare** Spalten; für Zeitachsen bevorzugt zeitliche.

**Sortierung:** Das Feld **Sortierung** legt fest, wonach die Ergebnisse geordnet werden (eine Metrik
oder Spalte), die Pfeile daneben die Richtung (aufsteigend ↑ / absteigend ↓). Zusammen mit dem
**Zeilenlimit** ergibt das „Top N“-Auswertungen, z. B. die 5 umsatzstärksten Länder.

**Serienlimit (Top N):** Bei Balken und Linien mit **Dimension für Serien** begrenzt es die Anzahl
der Serien auf die N größten (nach der Metrik in **Serienlimit sortiert nach**). `0` bedeutet alle.

---

## Filter

Filter schränken die Zeilen ein, **bevor** gerechnet wird. Mehrere Filter gelten gemeinsam (UND).

![Filter-Editor](bilder/filter-editor.png)

1. Im Abschnitt **Filter** auf **+ Filter hinzufügen** klicken.
2. **Spalte** wählen (nur filterbare Spalten).
3. **Operator** wählen. Welche angeboten werden, hängt vom Spaltentyp ab:

| Spaltentyp | Operatoren                                                                                                 |
| ---------- | ---------------------------------------------------------------------------------------------------------- |
| Text       | gleich, ungleich, in, nicht in, wie, wie (ohne Groß-/Kleinschreibung), nicht wie, ist leer, ist nicht leer |
| Zahl       | gleich, ungleich, größer/kleiner als, größer/kleiner oder gleich, in, nicht in, ist leer, ist nicht leer   |
| Ja/Nein    | ist wahr, ist falsch, ist leer                                                                             |
| Zeitpunkt  | im Zeitbereich                                                                                             |

4. **Wert** bzw. **Werte** eingeben. Bei **in** / **nicht in** schlägt die Liste die vorhandenen
   Werte der Spalte vor; mehrere sind möglich.
5. **Speichern**. Der Filter erscheint als Chip, z. B. „country in Germany, France“. Ein Klick öffnet
   ihn wieder, das × entfernt ihn.

**Platzhalter bei „wie“:** `%` steht für beliebig viele Zeichen. `Ger%` findet alles, was mit „Ger“
beginnt; `%land%` alles, was „land“ enthält.

**Leere Werte:** „ist leer“ findet Zeilen ohne Angabe (in Charts als `∅` dargestellt), z. B. die 45
Bestellpositionen ohne Kanal.

---

## Zeit

Der Abschnitt **Zeit** hat bis zu drei Felder:

| Feld            | Bedeutung                                                                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Zeitspalte**  | Auf welche Spalte sich der Zeitbereich bezieht. Vorbelegt ist die Zeitspalte des Datasets (z. B. `order_date`).                                                                      |
| **Time Grain**  | Wie fein nach Zeit gruppiert wird: Sekunde … Stunde, Tag, Woche, Monat, Quartal, Jahr. Erscheint nur, wenn nach einer zeitlichen Spalte gruppiert wird (z. B. X-Achse `order_date`). |
| **Zeitbereich** | Welche Zeitspanne berücksichtigt wird.                                                                                                                                               |

### Den Zeitbereich wählen

Ein Klick auf das Feld **Zeitbereich** öffnet einen Dialog mit vier Modi:

| Modus                 | Beispiel                                 | Verwendung                                    |
| --------------------- | ---------------------------------------- | --------------------------------------------- |
| **Kein Filter**       | –                                        | alle Daten                                    |
| **Letzte …**          | Letzter Tag, Woche, Monat, Quartal, Jahr | gleitende Zeiträume bis heute                 |
| **Erweitert**         | Start `6 months ago`, Ende `today`       | freie Ausdrücke, auch offen („ab 2026-01-01“) |
| **Benutzerdefiniert** | Start und Ende per Kalender              | feste Daten                                   |

![Zeitbereich: Letzte …](bilder/zeitbereich-letzte.png) ![Zeitbereich: Erweitert](bilder/zeitbereich-erweitert.png)

Unten zeigt **Aufgelöstes Intervall** die tatsächlichen Grenzen, z. B. `2025-12-30 ≤ t < 2026-06-30`.
**Übernehmen** setzt den Zeitbereich.

Im Modus **Erweitert** sind je Seite erlaubt: ein Datum (`2026-01-01`), `today`, `now`,
`<Zahl> <Einheit> ago` (z. B. `7 days ago`) oder `<Zahl> <Einheit> later`. Ein leeres Feld bedeutet
„offen“. Alle Einheiten und Beispiele stehen in [Kapitel 9](09-tipps-und-faq.md#zeitbereich-ausdrücke).

> **Denken Sie an das Demo-Datum:** „Heute“ ist in der Demo der 30.06.2026
> ([Details](01-erste-schritte.md#wichtig-zu-wissen-das-datum-heute)).

---

## Der Reiter „Anpassen“

Hier bestimmen Sie, **wie** der Chart aussieht. Änderungen wirken sofort.

![Reiter Anpassen bei einem Donut-Diagramm](bilder/builder-anpassen.png)

Bei allen Typen gibt es im Abschnitt **Darstellung**:

| Feld                                           | Wirkung                                                                                                                                                                           |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Titel anzeigen**                             | Name des Charts über dem Chart (Vorschau, eingebettete Charts); in Dashboards der Name in der Kopfzeile der Kachel. Aus: kein Name, das Kachel-Menü bleibt.                       |
| **Farbschema**                                 | Standard, Pastell, Kräftig, Erdtöne, Monochrom                                                                                                                                    |
| **Zahlenformat**                               | z. B. `Adaptiv`, `1.234`, `1.234,56`, `12,3 %`, `1.234,56 €` (siehe [Formate](09-tipps-und-faq.md#zahlenformate))                                                                 |
| **Datumsformat**                               | z. B. `Adaptiv`, `30.06.2026`, `Jun 2026`. Ist es gröber als die Zeitkörnung (`Jun 2026` bei Tagen), erscheint ein Warnhinweis: Mehrere Balken tragen dann dieselbe Beschriftung. |
| **Legende anzeigen**, **Position der Legende** | Oben, unten, links, rechts                                                                                                                                                        |

Dazu kommen typspezifische Optionen, z. B. **Donut** und **Beschriftung** bei der Torte oder
**Stapeln** bei Balken. Manche Optionen haben einen grauen **Hilfetext** darunter, der ihre Wirkung
erklärt. Alle Optionen je Typ: [Kapitel 4](04-visualisierungstypen.md).

**Welches Zahlenformat gilt?** Die Reihenfolge ist:

1. ein Format je Metrik (nur Tabelle: **Zahlenformat je Metrik**),
2. das gewählte **Zahlenformat** des Charts,
3. das Format der gespeicherten Metrik (z. B. Euro bei „Total revenue“),
4. sonst **Adaptiv**.

Achsen zeigen große Zahlen kompakt („1,5 Mio. €“), Tabellen und Tooltips immer vollständig.

---

## Ergebnis, Query und Samples

Unter dem Chart stehen drei Reiter. Rechts daneben: Anzahl der Ergebniszeilen und Abfragezeit.

| Reiter       | Inhalt                                                                                                                                       |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Ergebnis** | Die berechneten Werte als Tabelle – ungerundet und mit technischen Spaltennamen. Ideal zum Nachprüfen.                                       |
| **Query**    | Die Abfrage als SQL-ähnlicher Text. Zeigt, was genau berechnet wird. Mit Demo-Server ist es das SQL, das die Datenbank tatsächlich ausführt. |
| **Samples**  | Bis zu 100 **Rohzeilen**, die in die Berechnung eingehen (mit allen Filtern des Charts).                                                     |

![Reiter Query](bilder/ergebnis-query.png)

> **Tipp:** Wenn ein Chart „falsch aussieht“, prüfen Sie zuerst **Samples**: Sind die erwarteten
> Zeilen dabei? Dann **Query**: Stimmen Filter und Gruppierung?

---

## Speichern

**Speichern** oben rechts öffnet den Dialog:

![Dialog Chart speichern](bilder/speichern-dialog.png)

| Feld                        | Bedeutung                                                                                           |
| --------------------------- | --------------------------------------------------------------------------------------------------- |
| **Chart-Name \***           | Pflicht, bis 250 Zeichen. Erscheint in Listen und als Titel in Dashboards.                          |
| **Beschreibung**            | Optional, erscheint in der Chart-Liste unter dem Namen.                                             |
| **Zu Dashboard hinzufügen** | **Nicht hinzufügen**, **Bestehendes Dashboard** (Auswahl) oder **Neues Dashboard** (Titel eingeben) |

Wird der Chart einem Dashboard hinzugefügt, landet er dort **unten** in Standardgröße. Scheitert das
Speichern, wird ein dafür neu angelegtes Dashboard wieder entfernt; Sie können es einfach erneut
versuchen, ohne leere Dashboards zu hinterlassen. Position und
Größe ändern Sie später im [Bearbeitungsmodus](06-dashboards.md#der-bearbeitungsmodus).

**Bestehenden Chart speichern:** Bei einem bereits gespeicherten Chart bietet der Dialog zwei Knöpfe:

| Knopf                         | Wirkung                                                                                            |
| ----------------------------- | -------------------------------------------------------------------------------------------------- |
| **Speichern (überschreiben)** | Ändert den bestehenden Chart. **Alle Dashboards** mit diesem Chart zeigen danach die neue Version. |
| **Als neuen Chart speichern** | Legt eine Kopie an; der ursprüngliche Chart bleibt unverändert.                                    |

> **Vorsicht beim Überschreiben:** Ein Chart kann in mehreren Dashboards stecken. Wenn Sie nur für
> ein Dashboard etwas ändern wollen, speichern Sie lieber als neuen Chart.

### Ungespeicherte Änderungen

Verlassen Sie den Builder mit ungespeicherten Änderungen (Navigation, Zurück-Taste), fragt die App
nach: **Bleiben** oder **Verlassen** (Änderungen gehen verloren). Beim Schließen oder Neuladen des
Tabs warnt der Browser.

Ein neuer Chart gilt erst als geändert, wenn Sie außer dem Dataset etwas einstellen oder einen Namen
vergeben. Öffnen Sie den Builder über ein Dataset und verlassen ihn gleich wieder, fragt die App nicht.

---

## CSV exportieren

**CSV exportieren** in der Kopfzeile lädt die Daten des Charts als CSV-Datei herunter – mit den
**aktuellen** Einstellungen, auch wenn sie noch nicht gespeichert sind. Die Datei lässt sich direkt in
Excel oder LibreOffice öffnen. Details: [Kapitel 7](07-filter-aktualisierung-export.md#csv-export).
