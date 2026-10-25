# 7. Filter, Aktualisierung und Export

## Native Filter

**Native Filter** sind Filter eines Dashboards. Sie stehen in der Filterleiste links und wirken auf
alle passenden Charts gleichzeitig. Das unterscheidet sie von den Filtern im Chart-Builder, die fest
zu einem Chart gehören. Beide wirken zusammen: Ein Chart, der im Builder auf `EMEA` gefiltert ist,
zeigt mit dem Dashboard-Filter „Region = APAC“ keine Daten.

### Filter verwenden

![Filterleiste mit ausgewählter, noch nicht angewendeter Region](bilder/filterleiste-ausstehend.png)

1. In der Filterleiste einen Wert wählen, z. B. **Region** = `EMEA`. Bei Mehrfachauswahl sind
   mehrere Werte möglich; die Liste ist durchsuchbar.
2. Weitere Filter setzen, z. B. **Zeitraum** = Letztes Jahr.
3. **Filter anwenden** klicken. Erst jetzt laden die betroffenen Charts neu.

Solange Änderungen noch nicht angewendet sind, steht **„Änderungen noch nicht angewendet“** in der
Leiste. So können Sie mehrere Filter ändern, ohne dass nach jeder Änderung alle Charts neu laden.

**Alle zurücksetzen** stellt die Standardwerte aller Filter her und wendet sie sofort an.

![Dashboard mit angewendetem Regionsfilter](bilder/dashboard-gefiltert.png)

### Filtertypen

| Filtertyp         | Bedienelement                      | Wirkung auf die Charts                                                      |
| ----------------- | ---------------------------------- | --------------------------------------------------------------------------- |
| **Wert**          | Auswahlliste mit Suche             | nur Zeilen mit den gewählten Werten (bei „Invertierte Auswahl“: ohne sie)   |
| **Zahlenbereich** | Schieberegler und Felder Min / Max | nur Zeilen, deren Wert im Bereich liegt; Grenzen ergeben sich aus den Daten |
| **Zeitbereich**   | Zeitbereichs-Dialog wie im Builder | ersetzt den Zeitbereich der Charts                                          |
| **Time Grain**    | Auswahl Tag, Woche, Monat …        | ersetzt die zeitliche Körnung (nur bei Charts, die nach Zeit gruppieren)    |
| **Zeitspalte**    | Auswahl einer zeitlichen Spalte    | ersetzt die Zeitspalte, auf die sich der Zeitbereich bezieht                |

**Beispiel im Dashboard „Sales Overview“:** Setzen Sie **Time Grain** = Quartal und wenden Sie an.
„Monthly Revenue by Region“ zeigt dann Quartale statt Monate, und die Big Number „Total Revenue“
vergleicht das letzte Quartal mit dem vorletzten.

### Der Filter-Indikator

Wirkt mindestens ein Filter auf einen Chart, zeigt seine Kopfzeile einen **Trichter mit Zahl**. Fährt
man mit der Maus darüber (oder fokussiert ihn), listet ein Hinweis:

- **Angewendete Filter** mit ihren Werten, z. B. „Region: EMEA“,
- **Nicht auf diesen Chart anwendbar** – Filter mit Wert, die diesen Chart nicht betreffen, mit Grund
  („Spalte nicht im Dataset“, „keine Zeitspalte“, „Chart ohne Zeitachse“). **Time Grain** wirkt nur
  auf Charts, die nach einer Zeitspalte gruppieren; bei den übrigen steht es hier.

### Wann wirkt ein Filter auf einen Chart?

Alle drei Bedingungen müssen erfüllt sein:

1. **Geltungsbereich:** Der Chart ist im Geltungsbereich des Filters (Standard: alle Charts).
2. **Passende Daten:**
   - Wert- und Bereichsfilter: Das Dataset des Charts ist das Dataset des Filters **oder** hat eine
     Spalte mit **gleichem Namen**. Ein Filter auf `sales.product_line` wirkt deshalb auch auf einen
     Chart aus `inventory`, das ebenfalls `product_line` hat.
   - Zeitfilter: Das Dataset ist das des Filters **oder** hat eine zeitliche Spalte.
3. **Wert:** Der Filter hat einen Wert. Ein leerer Filter wirkt nicht.

### Pflichtfilter

Ein Filter kann als **Pflichtfilter** konfiguriert sein. Solange er keinen Wert hat, laden die Charts
in seinem Geltungsbereich nicht, sondern zeigen **„Bitte Filter setzen: …“**. Das ist nützlich bei
großen Datenmengen, die man nie ungefiltert abfragen möchte.

### Abhängige Filter

Ein Filter kann **von einem anderen abhängen** (Elternfilter). Dann bietet er nur Werte an, die zur
Auswahl des Elternfilters passen. Beispiel: Ist **Region** = `AMER` gewählt, bietet ein abhängiger
Filter **Land** nur noch „Canada“ und „United States“ an.

### Gefilterte Ansichten teilen

Die angewendeten Filterwerte stehen in der **Adresse** des Dashboards (Parameter `native_filters`).
Kopieren Sie die Adresse aus der Adresszeile und schicken Sie sie weiter: Wer sie öffnet, sieht das
Dashboard mit denselben Filtern. Lesezeichen speichern die Filter ebenso. Die Zurück-Taste des
Browsers springt dagegen nicht durch einzelne Filteränderungen, sondern zur vorigen Seite.

> Im Mock-Modus der Demo sieht der Empfänger allerdings seine eigenen Daten im Browser – eigene
> Dashboards existieren bei ihm nicht ([Erste Schritte](01-erste-schritte.md#wo-werden-meine-änderungen-gespeichert)).
> Mit Demo-Server sehen alle dieselben Dashboards, geteilte Links funktionieren dann auch für
> selbst angelegte Dashboards, sofern der Empfänger dieselbe Demo-App erreicht.

### Filter anlegen und ändern

Im [Bearbeitungsmodus](06-dashboards.md#der-bearbeitungsmodus) öffnet **Filter verwalten** (oder das
Zahnrad in der Filterleiste) den Dialog:

![Dialog Filter verwalten](bilder/filter-verwalten.png)

Links stehen die Filter (Papierkorb = löschen, **+ Filter hinzufügen** = neuer Filter), rechts die
Einstellungen des gewählten Filters:

| Feld                            | Bedeutung                                                                                                |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Name \***                     | Beschriftung in der Filterleiste                                                                         |
| **Filtertyp \***                | Wert, Zahlenbereich, Zeitbereich, Time Grain, Zeitspalte                                                 |
| **Dataset \***                  | woher die angebotenen Werte stammen                                                                      |
| **Spalte \***                   | welche Spalte gefiltert wird (nicht bei Zeit-Filtern)                                                    |
| **Mehrfachauswahl**             | (Wert) mehrere Werte wählbar                                                                             |
| **Ersten Wert als Default**     | (Wert) ohne Standardwert den ersten verfügbaren Wert vorauswählen                                        |
| **Aufsteigend sortieren**       | (Wert) Reihenfolge der angebotenen Werte                                                                 |
| **Invertierte Auswahl**         | (Wert) gewählte Werte **ausschließen** statt einschließen                                                |
| **Abhängig von (Elternfilter)** | (Wert) Werteliste nach einem anderen Filter einschränken                                                 |
| **Standardwert**                | Wert beim Öffnen des Dashboards und nach „Alle zurücksetzen“                                             |
| **Pflichtfilter**               | Charts laden erst, wenn ein Wert gesetzt ist                                                             |
| **Beschreibung**                | Hilfetext                                                                                                |
| **Geltungsbereich**             | Häkchen je Chart: auf welche Charts des Dashboards der Filter wirkt. Neue Charts sind automatisch dabei. |

> **Wichtig:** **Speichern** im Filter-Dialog speichert die Filter **sofort und dauerhaft** – auch wenn
> Sie die übrigen Änderungen am Dashboard danach verwerfen.

---

## Auto-Refresh

Dashboards können ihre Charts in festen Abständen neu laden – nützlich für Daten, die sich laufend
ändern, oder für Dashboards auf einem Bildschirm an der Wand.

![Menü Auto-Refresh](bilder/auto-refresh-menue.png)

| Aspekt                | Verhalten                                                                                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Einstellen**        | Kreispfeile in der Kopfzeile: Nicht aktualisieren, 10 / 30 Sekunden, 1 / 5 / 30 Minuten, 1 / 6 / 12 / 24 Stunden, oder **Benutzerdefiniert** (Sekunden, mindestens 10) |
| **Gültigkeit**        | Die Wahl gilt nur, solange Sie das Dashboard geöffnet haben. Den Standard beim Öffnen legen die [Eigenschaften](06-dashboards.md#eigenschaften) fest.                  |
| **Anzeige**           | Nach jeder Aktualisierung aller Charts (automatisch oder per **Jetzt aktualisieren**) steht dezent „Zuletzt aktualisiert: hh:mm:ss“ in der Kopfzeile.                  |
| **Hintergrund-Tab**   | Pausiert, solange der Tab nicht sichtbar ist; beim Zurückkehren wird sofort aktualisiert, falls fällig.                                                                |
| **Bearbeitungsmodus** | Pausiert.                                                                                                                                                              |
| **Langsame Abfragen** | Die nächste Runde startet erst, wenn die vorige fertig ist – es stauen sich keine Abfragen.                                                                            |
| **Manuell**           | **Jetzt aktualisieren** (⟳) lädt sofort und startet den Zeitabstand neu.                                                                                               |

Das Dashboard **Web Traffic** startet mit 30 Sekunden. In der Demo ändern sich die Daten nicht – Sie
sehen das Neuladen nur an der Uhrzeit „Zuletzt aktualisiert“.

---

## CSV-Export

Daten lassen sich an drei Stellen als CSV-Datei herunterladen:

| Ort                                           | Exportiert werden                                                          |
| --------------------------------------------- | -------------------------------------------------------------------------- |
| Chart-Builder → **CSV exportieren**           | die **aktuellen** Einstellungen, auch ungespeichert                        |
| Chart-Liste → Download-Symbol                 | die **gespeicherten** Einstellungen                                        |
| Dashboard → Kachel-Menü → **CSV exportieren** | die gespeicherten Einstellungen **plus die angewendeten Dashboard-Filter** |

**Was steht in der Datei?** Die Ergebniszeilen des Charts mit einer Kopfzeile. Bei **Big Number** und
**Pivot-Tabelle** sind es die Detaildaten (z. B. je Monat bzw. je Zelle), nicht nur die angezeigte
Zahl bzw. Summen.

**Dateiname:** Name des Charts in Kleinbuchstaben mit Bindestrichen plus Zeitstempel, z. B.
`revenue-by-region_20261020-143005.csv`.

**Format:**

- Trennzeichen **Komma**, Dezimalpunkt (`1234.5`), Zeitangaben im ISO-Format
  (`2026-06-29T14:05:00.000Z`).
- Zeichensatz UTF-8 mit Kennung, damit Umlaute in Excel richtig erscheinen.
- Werte sind ungerundet und ohne Tausenderpunkte oder Währungszeichen.
- Texte, die mit `=`, `+`, `-` oder `@` beginnen, erhalten ein vorangestelltes Hochkomma
  (`'=Summe`). Excel und andere Tabellenkalkulationen zeigen sie so als Text an, statt sie als Formel
  auszuführen. Zahlen sind davon nicht betroffen.

> **In deutschem Excel öffnen:** Ein Doppelklick auf die Datei schreibt bei deutscher
> Ländereinstellung oft alles in Spalte A. Stattdessen: Excel öffnen → **Daten** → **Aus Text/CSV** →
> Datei wählen → Trennzeichen **Komma** → **Laden**. In LibreOffice Calc fragt ein Dialog beim Öffnen
> nach dem Trennzeichen; dort **Komma** wählen und als Sprache „Englisch (USA)“, damit der Dezimalpunkt
> richtig erkannt wird.

---

## Daten anzeigen statt exportieren

Für einen schnellen Blick auf die Zahlen ist kein Export nötig: Im Dashboard zeigt **Kachel-Menü →
Daten anzeigen** die Werte des Charts als Tabelle; im Chart-Builder der Reiter **Ergebnis**.
