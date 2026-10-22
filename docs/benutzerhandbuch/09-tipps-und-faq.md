# 9. Tipps, Formate und FAQ

## Zeitbereich-Ausdrücke

Im Zeitbereichs-Dialog, Modus **Erweitert**, geben Sie **Start** und **Ende** frei ein. Jede Seite
darf sein:

| Eingabe                  | Bedeutung                                      | Beispiel (heute = 30.06.2026) |
| ------------------------ | ---------------------------------------------- | ----------------------------- |
| _(leer)_                 | offen – keine Grenze                           | –                             |
| `today`                  | heute, 0:00 Uhr                                | 2026-06-30 00:00              |
| `now`                    | jetzt (mit Uhrzeit)                            | 2026-06-30 00:00 in der Demo  |
| `2026-01-01`             | ein Datum, 0:00 Uhr                            | 2026-01-01 00:00              |
| `2026-01-01 12:30`       | Datum mit Uhrzeit (auch `2026-01-01T12:30:00`) | 2026-01-01 12:30              |
| `<Zahl> <Einheit> ago`   | so weit in der Vergangenheit                   | `3 months ago` → 2026-03-30   |
| `<Zahl> <Einheit> later` | so weit in der Zukunft                         | `1 week later` → 2026-07-07   |

**Einheiten:** `seconds`, `minutes`, `hours`, `days`, `weeks`, `months`, `quarters`, `years` – auch in
der Einzahl (`day`) oder kurz (`s`, `min`, `h`, `d`, `w`, `y`). Tage und größere Einheiten zählen ab
heute 0:00 Uhr, Sekunden bis Stunden ab jetzt.

**Grenzen:** Der Start gehört zum Zeitbereich, das Ende nicht (`Start ≤ t < Ende`). Für „das ganze Jahr
2025“ geben Sie also Start `2025-01-01`, Ende `2026-01-01` ein.

| Sie möchten …                         | Start         | Ende         |
| ------------------------------------- | ------------- | ------------ |
| das Jahr 2025                         | `2025-01-01`  | `2026-01-01` |
| das erste Quartal 2026                | `2026-01-01`  | `2026-04-01` |
| alles ab 1. März 2026                 | `2026-03-01`  | _(leer)_     |
| alles bis Ende 2025                   | _(leer)_      | `2026-01-01` |
| die letzten 90 Tage                   | `90 days ago` | `today`      |
| die letzten 6 vollen Monate (bis Mai) | `2025-12-01`  | `2026-06-01` |

Die Zeile **Aufgelöstes Intervall** im Dialog zeigt sofort, welche Grenzen sich ergeben; bei einem
Tippfehler erscheint „Ungültiger Zeitbereich“.

## Zahlenformate

Auswahl im Reiter **Anpassen** → **Zahlenformat** (bei Tabellen auch je Metrik). Beispiele für die
Werte 1.234.567,891 · 0,1234 · 42 in deutscher Sprache:

| Format         | Name in der Auswahl | 1.234.567,891    | 0,1234    | 42         | Geeignet für                  |
| -------------- | ------------------- | ---------------- | --------- | ---------- | ----------------------------- |
| `SMART_NUMBER` | Adaptiv             | `1,2 Mio.`       | `0,123`   | `42`       | Standard, kompakt             |
| `,d`           |                     | `1.234.568`      | `0`       | `42`       | Anzahlen, Stückzahlen         |
| `,.2f`         |                     | `1.234.567,89`   | `0,12`    | `42,00`    | Dezimalzahlen                 |
| `.1%`          |                     | `123456789,1 %`  | `12,3 %`  | `4200,0 %` | Anteile (Wert 0,123 = 12,3 %) |
| `.2%`          |                     | –                | `12,34 %` | –          | Anteile, genauer              |
| `€,.2f`        |                     | `1.234.567,89 €` | `0,12 €`  | `42,00 €`  | Beträge                       |
| `€,.0f`        |                     | `1.234.568 €`    | `0 €`     | `42 €`     | große Beträge                 |
| `$,.2f`        |                     | `1.234.567,89 $` | `0,12 $`  | `42,00 $`  | Dollarbeträge                 |

- **Prozentformate** erwarten Anteile zwischen 0 und 1 (wie `bounce_rate`). Eine Zahl wie 42 wird zu
  4.200 %.
- **Achsen** zeigen große Zahlen immer kompakt („1,5 Mio. €“), Tabellen und Tooltips vollständig.
- Ohne eigenes Format übernimmt ein Chart das Format einer gespeicherten Metrik (z. B. Euro bei
  „Total revenue“).

## Datumsformate

Auswahl im Reiter **Anpassen** → **Datumsformat**. Beispiel 29.06.2026, 14:05 Uhr:

| Format              | Anzeige                                              |
| ------------------- | ---------------------------------------------------- |
| Adaptiv             | `2026-06-29 14:05` (um Mitternacht nur `2026-06-29`) |
| `%Y-%m-%d`          | `2026-06-29`                                         |
| `%d.%m.%Y`          | `29.06.2026`                                         |
| `%Y-%m-%d %H:%M:%S` | `2026-06-29 14:05:00`                                |
| `%d.%m.%Y %H:%M`    | `29.06.2026 14:05`                                   |
| `%b %Y`             | `Jun 2026`                                           |
| `%Y`                | `2026`                                               |

Alle Zeiten sind UTC. Passt das Datumsformat zum Time Grain (z. B. `%b %Y` bei Monat), wird die
X-Achse besonders gut lesbar.

## Tastenkürzel

| Wo                                      | Taste                               | Wirkung                                      |
| --------------------------------------- | ----------------------------------- | -------------------------------------------- |
| Chart-Builder                           | **Strg+Enter**                      | Chart aktualisieren (auch in Eingabefeldern) |
| Chart-Builder, Metrik-Chip fokussiert   | **Alt+←** / **Alt+→**               | Metrik in der Reihenfolge verschieben        |
| Dashboard bearbeiten                    | **Strg+Z**                          | Rückgängig                                   |
| Dashboard bearbeiten                    | **Strg+Y** oder **Strg+Umschalt+Z** | Wiederholen                                  |
| Dashboard bearbeiten, Kachel fokussiert | **Pfeiltasten**                     | Kachel verschieben                           |
| Dashboard bearbeiten, Kachel fokussiert | **Umschalt+Pfeiltasten**            | Größe ändern                                 |
| Dialoge, Menüs                          | **Escape**                          | schließen                                    |
| überall                                 | **Tab** / **Umschalt+Tab**          | zum nächsten / vorigen Bedienelement         |

---

## FAQ und Problemlösungen

### Der Chart zeigt „Keine Ergebnisse“

Die Abfrage hat funktioniert, aber keine Zeile erfüllt alle Bedingungen. Prüfen Sie:

- **Zeitbereich:** Liegt er in den Daten? `web_traffic` umfasst nur April bis Juni 2026,
  `inventory`-Nachlieferungen nur Mai und Juni 2026. „Heute“ ist in der Demo der 30.06.2026.
- **Filter:** Schließen sich zwei Filter gegenseitig aus (z. B. `region` = EMEA und `country` =
  Japan)?
- **Dashboard-Filter:** Im Dashboard wirken zusätzlich die Filter der Filterleiste (Trichter-Symbol).

### Im Dashboard zeigt ein Chart andere Zahlen als im Chart-Builder

Im Dashboard wirken die **angewendeten Dashboard-Filter** zusätzlich. Das Trichter-Symbol an der Kachel
zeigt, welche. Auch ein Time-Grain- oder Zeitraum-Filter des Dashboards ersetzt die Einstellung des
Charts.

### Die Big Number zeigt nicht die Gesamtsumme

Mit **Trend anzeigen** zeigt sie den Wert der **letzten Periode**. Für eine Gesamtsumme den Trend
ausschalten ([Kapitel 4](04-visualisierungstypen.md#big-number)).

### Die Summe in Tabelle oder Pivot-Tabelle ist nicht die Summe der Zeilen

Bei Durchschnitten (`AVG`) und eindeutigen Anzahlen (`COUNT_DISTINCT`) ist das richtig so: Die Summe
wird über alle Rohdaten neu berechnet. Der Durchschnitt aller Positionen ist nicht der Durchschnitt der
Länder-Durchschnitte.

### Was bedeutet „∅“?

Ein leerer Wert (keine Angabe), z. B. die 45 Bestellungen ohne Vertriebskanal. `∅` steht in Achsen,
Legenden und Tabellen immer am Ende. Mit dem Filter **ist leer** / **ist nicht leer** finden oder
entfernen Sie diese Zeilen.

### In der Sortierung und im Metrik-Chip steht „total_revenue“ statt „Total revenue“

Die Auswahl **Sortierung** und die Chips im Feld **Metriken** zeigen bei gespeicherten Metriken deren
technischen Namen. Gemeint ist dieselbe Metrik; Legenden, Achsen und Tabellen verwenden den
Anzeigenamen.

### Der Zeitbereichs-Dialog ist unten abgeschnitten, „Übernehmen“ ist nicht erreichbar

Der Dialog öffnet sich unterhalb des Feldes und wächst beim Wechsel auf **Erweitert** oder
**Benutzerdefiniert** nach unten. Bei niedrigen Fenstern ragt er dann über den Bildschirmrand.
Abhilfe:

- Die Ansicht verkleinern (**Strg + Minus**), den Zeitbereich festlegen, danach **Strg + 0**.
- Oder per Tastatur: Nach der Eingabe im Feld **Ende** dreimal **Tab** drücken (der Fokus springt
  über **Abbrechen** zu **Übernehmen**), dann **Enter**.
- Oder das Browserfenster vergrößern bzw. den Vollbildmodus des Browsers (**F11**) verwenden.

### Beim Speichern eines Filters erscheint „Ungespeicherte Änderungen“

Speichern Sie im Bearbeitungsmodus Filter (**Filter verwalten** → **Speichern**), während das Layout
noch ungespeicherte Änderungen hat, erscheint fälschlich die Frage „Es gibt ungespeicherte Änderungen.
Trotzdem verlassen?“. Wählen Sie **Bleiben** – die Filter sind gespeichert, Ihre Layout-Änderungen
bleiben erhalten. Dasselbe kann beim **Filter anwenden** im Bearbeitungsmodus passieren. Vermeiden
lässt es sich, indem Sie Filter vor dem Layout bearbeiten oder das Layout vorher speichern.

### Die Option „Titel anzeigen“ bewirkt nichts

Das ist in dieser Version so. In Dashboards steht der Name des Charts immer in der Kopfzeile der
Kachel; mit **Titel überschreiben** ändern Sie ihn dort.

### Achsen- oder Tortenbeschriftungen fehlen oder sind abgeschnitten

Bei wenig Platz blendet das Diagramm einzelne Achsenbeschriftungen aus und kürzt oder bricht
Beschriftungen um. Abhilfen: Kachel im Dashboard breiter ziehen, beim Balkendiagramm **Orientierung**
horizontal wählen, bei der Torte **Beschriftung** auf **Prozent** oder **Keine Beschriftung** stellen
und die Legende nutzen, oder den Chart über **Vollbild** ansehen. Tooltips (Maus über das Element)
zeigen immer den vollständigen Namen und Wert.

### Die Legende hat Pfeile und „1/2“

Passen nicht alle Einträge in eine Zeile, blättert die Legende. Die Pfeile wechseln die Seite. Ein Klick
auf einen Legendeneintrag blendet die Serie aus und wieder ein.

### Eine Kachel zeigt dauerhaft „Wird geladen …“

Kurz ist das normal (Laden nach Bedarf, höchstens sechs Abfragen gleichzeitig). Bleibt es, scrollen Sie
die Kachel einmal ganz in den sichtbaren Bereich oder wählen Sie im Kachel-Menü **Neu laden**. Hilft
das nicht, die Seite neu laden (**F5**).

### Eine Kachel zeigt „Chart nicht gefunden“

Der Chart wurde gelöscht. Entfernen Sie die Kachel im Bearbeitungsmodus (**Aus Dashboard entfernen**)
oder fügen Sie einen anderen Chart hinzu.

### Meine Charts und Dashboards sind weg

Im Mock-Modus liegen Ihre Änderungen im Speicher **dieses Browsers**. In einem anderen Browser, einem
privaten Fenster oder nach dem Löschen der Website-Daten sehen Sie den Auslieferungszustand. Auch
„Mock-Daten zurücksetzen“ entfernt alle eigenen Inhalte.

Mit Demo-Server liegen sie in der Datenbank des Servers. Hält der Server sie nur im Arbeitsspeicher
(Standard), sind sie nach jedem Neustart des Servers weg.

### Woran erkenne ich, ob die Demo mit Mock-Backend oder mit Server läuft?

Am Abzeichen **„Mock-API“** in der Kopfzeile: Ist es zu sehen, beantwortet das Mock-Backend die
Anfragen im Browser. Fehlt es, arbeitet die Demo mit einem Server. Dann fehlt auch die Schaltfläche
„Mock-Daten zurücksetzen“ auf der Startseite ([Erste Schritte](01-erste-schritte.md#mit-dem-demo-server-starten)).

### Mit Demo-Server erscheint „Netzwerkfehler“ oder keine Daten

Der Server läuft nicht oder ist nicht erreichbar. Prüfen Sie, ob im Server-Fenster eine Meldung wie
`Started DemoApplication` steht und keine Fehlermeldung folgt. Starten Sie den Server bei Bedarf neu
und laden Sie die Seite. Weitere Ursachen und Lösungen stehen im
[Backend-Handbuch](../backend-handbuch/12-am-backend-entwickeln.md#1212-probleme-in-der-entwicklungsumgebung).

### Zeilen mit gleichen Werten stehen mit Demo-Server in anderer Reihenfolge

Die Zahlen sind in beiden Modi gleich. Haben mehrere Zeilen denselben Sortierwert, ordnet der Server
sie zusätzlich nach den Gruppierungsspalten, das Mock-Backend nach seiner internen Reihenfolge. Wenn
es auf die Reihenfolge ankommt, verlassen Sie sich bei Gleichstand nicht darauf.

### Beim Speichern erscheint „Jemand anderes hat inzwischen gespeichert“

Während Sie den Chart oder das Dashboard bearbeitet haben, hat jemand anderes (oder Sie selbst in
einem anderen Browser-Tab) dieselbe Seite gespeichert. Damit dessen Änderungen nicht verloren gehen,
wird Ihr Stand nicht gespeichert. Ihre Eingaben bleiben auf der Seite stehen. Merken Sie sich Ihre
Änderungen, laden Sie die Seite neu und nehmen Sie sie erneut vor. Im Chart-Builder können Sie
stattdessen auch **Speichern unter** wählen und eine Kopie anlegen.

### Die CSV-Datei steht in Excel in einer einzigen Spalte

Die Datei verwendet Kommas als Trennzeichen. Öffnen Sie sie über **Daten → Aus Text/CSV** und wählen
Sie **Komma** ([Kapitel 7](07-filter-aktualisierung-export.md#csv-export)).

### Ein Text in der CSV-Datei beginnt mit einem Hochkomma

Texte, die mit `=`, `+`, `-` oder `@` beginnen, bekommen beim Export ein `'` vorangestellt. So kann
ein Wert wie `=HYPERLINK(…)` in Excel keine Formel auslösen. Der eigentliche Wert steht dahinter.

### Warum sind Namen englisch, obwohl die Oberfläche deutsch ist?

Namen von Datasets, Spalten, Metriken, Charts und Dashboards stammen aus den Daten und werden nicht
übersetzt. Nur die Beschriftungen der Oberfläche wechseln mit der Sprache. Eigene Charts können Sie
beliebig benennen.

### Kann ich zwei Datasets in einem Chart kombinieren?

Nein, ein Chart nutzt genau ein Dataset. Stellen Sie Charts aus verschiedenen Datasets auf ein
Dashboard; ein Filter auf eine Spalte, die beide haben (z. B. `product_line` in `sales` und
`inventory`), wirkt auf beide.

### Wie viele Zeilen kann ein Chart verarbeiten?

Das **Zeilenlimit** begrenzt das Ergebnis auf höchstens 50.000 Zeilen (Standard 10.000, bei der Torte
25). Auch ohne eingestelltes Limit liefert der Server nie mehr als 50.000 Zeilen. Dauert eine Abfrage
auf dem Demo-Server länger als 30 Sekunden, bricht er sie ab und die Kachel zeigt „Serverfehler (504)“. Erreicht ein Ergebnis das Limit, fehlen Zeilen – erkennbar an der Zeilenzahl neben **Ergebnis**.
Gruppieren Sie dann gröber (z. B. Time Grain Monat statt Tag) oder filtern Sie.
