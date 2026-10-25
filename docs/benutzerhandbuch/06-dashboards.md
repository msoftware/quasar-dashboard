# 6. Dashboards

Ein Dashboard stellt mehrere Charts und Textblöcke in einem Raster zusammen. Filter in der linken
Leiste wirken auf alle passenden Charts gleichzeitig.

## Die mitgelieferten Dashboards

| Dashboard            | Adresse                      | Status         | Inhalt                                                                              |
| -------------------- | ---------------------------- | -------------- | ----------------------------------------------------------------------------------- |
| **Sales Overview**   | `/dashboards/sales-overview` | Veröffentlicht | 8 Charts aus `sales`, 2 Textblöcke; Filter **Region**, **Zeitraum**, **Time Grain** |
| **Web Traffic**      | `/dashboards/web-traffic`    | Veröffentlicht | 2 Charts aus `web_traffic`; aktualisiert sich standardmäßig alle **30 Sekunden**    |
| **Leeres Dashboard** | `/dashboards/empty`          | Entwurf        | leer – zum Ausprobieren des Bearbeitungsmodus                                       |

<details>
<summary>Gesamtansicht „Sales Overview“ (aufklappen)</summary>

![Das vollständige Dashboard Sales Overview](bilder/dashboard-ganz.png)

</details>

## Die Dashboard-Liste

Navigation: **Dashboards**

![Liste der Dashboards als Karten](bilder/dashboards-liste.png)

| Element                      | Funktion                                                                 |
| ---------------------------- | ------------------------------------------------------------------------ |
| **Dashboards durchsuchen …** | Sucht im Titel.                                                          |
| **Nur veröffentlichte**      | Blendet Entwürfe aus.                                                    |
| **Sortieren nach**           | Zuletzt geändert oder Titel.                                             |
| Kacheln / Liste (rechts)     | Umschalten zwischen Karten und Tabelle; die Wahl merkt sich der Browser. |
| **Neues Dashboard**          | Legt ein Dashboard an (siehe unten).                                     |

Passt kein Dashboard zu Suche oder Filter, erscheint „Keine passenden Dashboards“ mit
**Zurücksetzen**.

Jede Karte zeigt Titel, Status (**Veröffentlicht** / **Entwurf**), Beschreibung, Änderungsdatum und
Anzahl der Charts. Die Symbole unten:

| Symbol                           | Aktion                          | Wirkung                                                                               |
| -------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------- |
| Fenster mit Pfeil                | **Öffnen**                      | Dashboard ansehen (auch Klick auf den Titel)                                          |
| Stift                            | **Bearbeiten**                  | Dashboard direkt im Bearbeitungsmodus öffnen                                          |
| Zwei Blätter                     | **Duplizieren**                 | Kopie „Kopie von &lt;Titel&gt;“ mit gleichem Layout und gleichen Filtern, als Entwurf |
| Weltkugel (grün/durchgestrichen) | **Veröffentlichung umschalten** | zwischen Veröffentlicht und Entwurf wechseln                                          |
| Papierkorb (rot)                 | **Löschen**                     | fragt nach; die **Charts bleiben erhalten**, nur das Dashboard wird gelöscht          |

> **Veröffentlicht oder Entwurf?** Der Status ist eine Kennzeichnung für die Leser. Er schränkt in der
> Demo niemanden ein; Entwürfe lassen sich genauso öffnen und bearbeiten.

### Neues Dashboard anlegen

![Dialog Neues Dashboard](bilder/dashboard-neu-dialog.png)

1. **Neues Dashboard** klicken.
2. **Titel** eingeben (Pflicht).
3. Optional einen **Slug** eingeben: ein sprechender Name für die Adresse, z. B. `vertrieb-emea` →
   `/dashboards/vertrieb-emea`. Erlaubt sind Kleinbuchstaben, Ziffern und Bindestriche; jeder Slug
   darf nur einmal vorkommen.
4. **Speichern**. Das neue, leere Dashboard öffnet sich im Bearbeitungsmodus.

---

## Ein Dashboard ansehen

![Dashboard Sales Overview](bilder/dashboard-ansicht.png)

### Kopfzeile

| Element                      | Funktion                                                                                                  |
| ---------------------------- | --------------------------------------------------------------------------------------------------------- |
| Titel, Beschreibung          | aus den Eigenschaften; bei Entwürfen zusätzlich das Abzeichen **Entwurf**                                 |
| ⟳ **Jetzt aktualisieren**    | lädt alle sichtbaren Charts neu, ohne zwischengespeicherte Ergebnisse                                     |
| Kreispfeile **Auto-Refresh** | automatisches Neuladen in festen Abständen ([Kapitel 7](07-filter-aktualisierung-export.md#auto-refresh)) |
| **Bearbeiten**               | wechselt in den [Bearbeitungsmodus](#der-bearbeitungsmodus)                                               |
| ⋮                            | **Alle neu laden**, **Vollbild** (blendet Navigation und Browserleisten aus; Escape beendet)              |

![Menü der Kopfzeile](bilder/dashboard-menue.png)

### Filterleiste

Links stehen die **nativen Filter** des Dashboards. Der Pfeil `‹` klappt die Leiste ein und aus; auf
schmalen Bildschirmen ist sie anfangs eingeklappt. Bedienung und Wirkung: [Kapitel 7](07-filter-aktualisierung-export.md).

### Das Raster

Charts und Textblöcke liegen in einem Raster mit 12 Spalten. Breite und Höhe jedes Elements sind
gespeichert.

- **Laden nach Bedarf:** Ein Chart lädt seine Daten erst, wenn er in die Nähe des sichtbaren Bereichs
  kommt. Charts weiter unten zeigen deshalb kurz **„Wird geladen …“**, wenn Sie hinscrollen.
- **Schmale Bildschirme:** Unter 600 px Breite stehen alle Elemente untereinander in voller Breite.
  Das gespeicherte Layout bleibt unverändert.
- **Farben:** Hat das Dashboard ein eigenes Farbschema, gilt es für alle Charts darin.

### Die Chart-Kachel

Jede Kachel hat eine Kopfzeile mit dem Namen des Charts (leer, wenn **Titel anzeigen** im Chart aus
ist), rechts gegebenenfalls einen
**Filter-Indikator** (Trichter mit Anzahl der wirkenden Filter, siehe
[Kapitel 7](07-filter-aktualisierung-export.md#der-filter-indikator)) und das Menü ⋮:

![Menü einer Chart-Kachel](bilder/chart-menue.png)

| Menüpunkt             | Wirkung                                                                                       |
| --------------------- | --------------------------------------------------------------------------------------------- |
| **Neu laden**         | Daten dieses Charts neu abfragen                                                              |
| **CSV exportieren**   | Daten als CSV-Datei – **mit den aktuell angewendeten Dashboard-Filtern**                      |
| **Daten anzeigen**    | die Zahlen hinter dem Chart als Tabelle in einem Dialog (auch hilfreich mit Bildschirmlesern) |
| **Im Builder öffnen** | den Chart im Chart-Builder bearbeiten                                                         |
| **Vollbild**          | den Chart allein in einem großen Dialog anzeigen                                              |

Mögliche Zustände einer Kachel:

| Anzeige                              | Bedeutung und Abhilfe                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| **Wird geladen …**                   | Die Daten werden abgefragt (höchstens sechs Charts gleichzeitig, die übrigen warten kurz).             |
| **Bitte Filter setzen: …**           | Ein **Pflichtfilter** hat keinen Wert. Wert in der Filterleiste wählen und **Filter anwenden**.        |
| **Chart nicht gefunden**             | Der Chart wurde gelöscht. Im Bearbeitungsmodus die Kachel entfernen.                                   |
| Fehlerkarte mit **Erneut versuchen** | Die Abfrage ist fehlgeschlagen. Erneut versuchen; besteht der Fehler, Einstellungen im Builder prüfen. |
| **Keine Ergebnisse**                 | Die Abfrage war erfolgreich, aber Filter oder Zeitbereich lassen keine Zeilen übrig.                   |

---

## Der Bearbeitungsmodus

**Bearbeiten** in der Kopfzeile (oder das Stift-Symbol in der Dashboard-Liste) öffnet den
Bearbeitungsmodus.

![Bearbeitungsmodus mit Elemente-Panel](bilder/bearbeiten.png)

Alle Änderungen sind zunächst ein **Entwurf**. Erst **Speichern** übernimmt sie; **Verwerfen** stellt
den letzten gespeicherten Stand wieder her. Ausnahme: **Filter verwalten** speichert sofort (siehe
unten). Während Sie bearbeiten, ist das Auto-Refresh angehalten.

### Die Werkzeugleiste

| Element                         | Funktion                                                                                 |
| ------------------------------- | ---------------------------------------------------------------------------------------- |
| Abzeichen **Bearbeitungsmodus** | zeigt, dass Sie bearbeiten                                                               |
| ↶ / ↷                           | **Rückgängig** / **Wiederholen** (auch **Strg+Z** / **Strg+Y** oder **Strg+Umschalt+Z**) |
| **Eigenschaften**               | Titel, Slug, Beschreibung, Status, Farbschema, Standard-Aktualisierung                   |
| **Filter verwalten**            | native Filter anlegen, ändern, löschen (auch über das Zahnrad in der Filterleiste)       |
| **Verwerfen**                   | alle ungespeicherten Änderungen verwerfen und den Bearbeitungsmodus verlassen            |
| **Speichern**                   | Änderungen speichern und den Bearbeitungsmodus verlassen                                 |

### Elemente hinzufügen

Rechts erscheint das Panel **Elemente** mit zwei Reitern:

- **Charts:** alle gespeicherten Charts, durchsuchbar. Bereits enthaltene sind mit „bereits im
  Dashboard“ markiert (Sie können sie trotzdem ein weiteres Mal einfügen).
- **Layout-Elemente:** **Markdown-Text** für Textblöcke.

Zum Hinzufügen gibt es zwei Wege:

| Weg                                    | Ergebnis                                         |
| -------------------------------------- | ------------------------------------------------ |
| Auf den Eintrag oder das **+** klicken | Das Element erscheint **unten links** im Raster. |
| Den Eintrag in das Raster **ziehen**   | Das Element landet dort, wo Sie es loslassen.    |

Lassen Sie ein Element nah am rechten Rand los, rückt es so weit nach links, dass es ganz ins Raster
passt.

![Ein leeres Dashboard nach dem Hinzufügen zweier Charts](bilder/dashboard-elemente-hinzugefuegt.png)

Neue Elemente haben Standardgrößen (Breite × Höhe in Rasterfeldern):

| Element    | Größe                |
| ---------- | -------------------- |
| Chart      | 6 × 8 (halbe Breite) |
| Big Number | 3 × 4                |
| Textblock  | 4 × 4                |

Ein Rasterfeld ist 1/12 der Breite breit und 50 px hoch. Die kleinste Größe ist 2 × 2.

### Verschieben und Größe ändern

| Aktion       | Maus                                     | Tastatur (Kachel fokussiert) |
| ------------ | ---------------------------------------- | ---------------------------- |
| Verschieben  | am Griff ⠿ links in der Kopfzeile ziehen | **Pfeiltasten**              |
| Größe ändern | an der Ecke unten rechts ziehen          | **Umschalt + Pfeiltasten**   |

Die anderen Elemente weichen automatisch aus und rücken nach oben, damit keine Lücken entstehen. Jede
abgeschlossene Bewegung ist ein Schritt für **Rückgängig**, auch eine mit den Pfeiltasten. Hat ein
gespeichertes Layout Lücken, schließt das Raster sie beim Bearbeiten; das allein gilt nicht als
ungespeicherte Änderung.

### Kachel-Menü im Bearbeitungsmodus

Zusätzlich zu den Punkten der Ansicht:

| Menüpunkt                   | Wirkung                                                                                              |
| --------------------------- | ---------------------------------------------------------------------------------------------------- |
| **Titel überschreiben**     | anderer Titel nur in diesem Dashboard (der Chart selbst behält seinen Namen); leer lassen = Original |
| **Aus Dashboard entfernen** | entfernt die Kachel; der Chart bleibt in der Chart-Liste erhalten                                    |

### Textblöcke (Markdown)

Textblöcke eignen sich für Überschriften, Erklärungen, Hinweise und Links.

![Editor für Textblöcke](bilder/markdown-editor.png)

- **Anlegen:** Reiter **Layout-Elemente** → **Markdown-Text** klicken oder ins Raster ziehen.
- **Bearbeiten:** doppelt auf den Textblock klicken oder auf das Stift-Symbol. Links steht der Text,
  rechts die Vorschau.
- **Hintergrund:** **Karte** (mit Rahmen, wie Chart-Kacheln) oder **Transparent** (Text direkt auf dem
  Hintergrund, gut für Überschriften).
- **Löschen:** Papierkorb-Symbol in der Kopfzeile des Textblocks.

Die wichtigsten Markdown-Auszeichnungen:

| Eingabe                       | Ergebnis                   |
| ----------------------------- | -------------------------- |
| `## Überschrift`              | große Überschrift          |
| `### Unterüberschrift`        | kleinere Überschrift       |
| `**fett**`, `*kursiv*`        | **fett**, _kursiv_         |
| `- Punkt`                     | Aufzählung                 |
| `1. Punkt`                    | nummerierte Liste          |
| `[Text](https://example.com)` | Link (öffnet in neuem Tab) |
| `` `Code` ``                  | `Code`                     |
| Leerzeile                     | neuer Absatz               |

Ein einfacher Zeilenumbruch im Text wird auch in der Anzeige ein Zeilenumbruch. HTML-Tags werden aus
Sicherheitsgründen nicht ausgeführt, sondern als Text gezeigt.

### Eigenschaften

![Dialog Dashboard-Eigenschaften](bilder/eigenschaften-dialog.png)

| Feld                                  | Bedeutung                                                                                     |
| ------------------------------------- | --------------------------------------------------------------------------------------------- |
| **Titel \***                          | Name des Dashboards                                                                           |
| **Slug**                              | Teil der Adresse (`/dashboards/<slug>`); leer = Adresse mit Nummer                            |
| **Beschreibung**                      | Text unter dem Titel und in der Liste                                                         |
| **Veröffentlicht**                    | Status Veröffentlicht oder Entwurf                                                            |
| **Farbschema (gilt für alle Charts)** | ein Schema für alle Charts des Dashboards, oder **Chart-Standard** (jeder Chart behält seins) |
| **Standard-Aktualisierungsintervall** | Auto-Refresh, das beim Öffnen des Dashboards aktiv ist (z. B. 30 Sekunden bei „Web Traffic“)  |

**Übernehmen** schließt den Dialog. Gespeichert wird erst mit **Speichern** in der Werkzeugleiste.

### Filter verwalten

Native Filter konfigurieren Sie über **Filter verwalten**. Da es ein eigenes Thema ist, beschreibt es
[Kapitel 7](07-filter-aktualisierung-export.md#filter-anlegen-und-ändern).

### Bearbeitung beenden

- **Speichern** übernimmt alles und kehrt zur Ansicht zurück.
- **Verwerfen** verwirft alles seit dem letzten Speichern.
- Verlassen Sie die Seite mit ungespeicherten Änderungen, fragt die App nach (**Bleiben** /
  **Verlassen**).

> **Ein Dashboard bearbeiten, ohne Charts zu verändern:** Titel überschreiben, Größe und Position
> ändern Charts nicht – sie betreffen nur dieses Dashboard. Änderungen **im Chart-Builder** dagegen
> wirken in allen Dashboards, die den Chart enthalten.
