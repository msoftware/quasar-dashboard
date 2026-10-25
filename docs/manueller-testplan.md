# Manueller Testplan: Demo-App mit Spring-Boot-Backend

Dieser Plan testet **alle Funktionen** der Oberfläche (`@jentsch/quasar-dashboard` in der Demo-App)
im Zusammenspiel mit dem **Spring-Boot-Demo-Server** einmal von Hand. Der Chart-Builder ist am
ausführlichsten beschrieben: jedes Feld, jeder Visualisierungstyp und jede Option hat einen eigenen
Testfall.

Die erwarteten Ergebnisse beruhen auf den festen Beispieldaten („heute“ = 30.06.2026). Zahlen,
Namen und Bedienelemente stammen aus dem [Benutzerhandbuch](benutzerhandbuch/README.md); dort
stehen auch Screenshots der meisten Ansichten.

## Inhalt

- [0. So wird getestet](#0-so-wird-getestet)
- [1. Testumgebung aufbauen](#1-testumgebung-aufbauen)
- [2. Referenzdaten](#2-referenzdaten)
- [A. Rahmen der App](#a-rahmen-der-app)
- [B. Datasets](#b-datasets)
- [C. Chart-Liste](#c-chart-liste)
- [D. Chart-Builder](#d-chart-builder)
- [E. Dashboard-Liste](#e-dashboard-liste)
- [F. Dashboard ansehen](#f-dashboard-ansehen)
- [G. Dashboard bearbeiten](#g-dashboard-bearbeiten)
- [H. Native Filter](#h-native-filter)
- [I. Auto-Refresh](#i-auto-refresh)
- [J. CSV-Export](#j-csv-export)
- [K. Spielwiese](#k-spielwiese)
- [L. Zusammenspiel mit dem Backend](#l-zusammenspiel-mit-dem-backend)
- [M. Querschnitt: Sprache, Dunkelmodus, Tastatur, Bildschirmgrößen](#m-querschnitt-sprache-dunkelmodus-tastatur-bildschirmgrößen)
- [N. Gegenprobe mit dem Mock-Backend (optional)](#n-gegenprobe-mit-dem-mock-backend-optional)
- [Z. Abschluss](#z-abschluss)

---

## 0. So wird getestet

**Ablauf.** Die Abschnitte A bis M nacheinander abarbeiten. Innerhalb eines Abschnitts bauen manche
Testfälle aufeinander auf; das steht dann in der Spalte „Schritte“. Testfälle, die Daten verändern
(Löschen, Überschreiben), stehen bewusst am Ende ihres Abschnitts.

**Ergebnis eintragen.** In der Spalte **Erg.** eines jeden Testfalls:

| Zeichen | Bedeutung                                                            |
| ------- | -------------------------------------------------------------------- |
| ☐       | noch nicht getestet                                                  |
| ✅      | bestanden: Verhalten wie erwartet                                    |
| ❌      | fehlgeschlagen: Fehlerbericht anlegen (Vorlage in [Z](#z-abschluss)) |
| ⚠️      | bestanden mit Auffälligkeit: Bemerkung notieren                      |
| ⏭️      | übersprungen: Grund notieren                                         |

**Werkzeuge.** Chrome oder Edge mit geöffneten Entwicklertools (F12), Reiter **Netzwerk** mit Filter
`api/v1`. Viele Testfälle prüfen dort zusätzlich Anfrage und Antwort.

**Zurücksetzen.** Der Demo-Server hält seine Datenbank im Arbeitsspeicher. Ein Neustart des Servers
stellt den Auslieferungszustand wieder her (Abschnitt [1.4](#14-auslieferungszustand-wiederherstellen)).

---

## 1. Testumgebung aufbauen

### 1.1 Voraussetzungen

| Was             | Version / Hinweis                                            |
| --------------- | ------------------------------------------------------------ |
| Node.js         | ≥ 22                                                         |
| pnpm            | 12 (`corepack enable`)                                       |
| JDK             | 21 (`java -version`)                                         |
| Browser         | Chrome oder Edge (aktuell), Fenster mindestens 1280 px breit |
| Stand des Codes | `git log --oneline -1` notieren: ____________________        |
| Abhängigkeiten  | einmalig `pnpm install` im Projektordner                     |

### 1.2 Server starten (Fenster 1)

```powershell
cd backend
./gradlew :quasar-dashboard-backend-demo:bootRun
```

Erwartet: Nach etwa 10 bis 20 Sekunden erscheint `Started DemoApplication`. Der Server läuft auf
Port 8080 mit H2 im Arbeitsspeicher und den Beispieldaten. Ist der Port belegt, mit
`--args='--server.port=8082'` starten und unten `8082` statt `8080` verwenden.

> **Wichtig während des Tests:** Kein `./gradlew build` (oder `test`, `jar`) in einem weiteren
> Fenster ausführen, solange der Server läuft. Der Build überschreibt die Bibliotheks-JAR, und
> einzelne Endpunkte antworten danach mit 500 ([Backend-Handbuch, 12.12](backend-handbuch/12-am-backend-entwickeln.md#1212-probleme-in-der-entwicklungsumgebung)).

### 1.3 Demo-App mit Dev-Proxy starten (Fenster 2)

```powershell
cd apps/demo
$env:VITE_MOCK_API = "false"; $env:QD_API_PROXY = "http://localhost:8080"; pnpm quasar dev
```

Bash: `VITE_MOCK_API=false QD_API_PROXY=http://localhost:8080 pnpm quasar dev`.

| Nr.  | Schritte                                                                  | Erwartetes Ergebnis                                                                            | Erg. |
| ---- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---- |
| U-01 | `http://localhost:9000/` öffnen (Port aus der Konsolenausgabe von Quasar) | Startseite erscheint; **kein** orangefarbenes Abzeichen „Mock-API“ in der Kopfzeile            | ☐    |
| U-02 | Startseite ansehen                                                        | Die Schaltfläche „Mock-Daten zurücksetzen“ fehlt                                               | ☐    |
| U-03 | Netzwerk-Reiter: **Datasets** öffnen                                      | Anfrage `GET /api/v1/dataset/?q=…` an **denselben Origin** wie die App (Port 9000), Status 200 | ☐    |
| U-04 | Antwort von U-03 ansehen                                                  | `count: 4`, `ids`, `result`; kein CORS-Fehler in der Konsole                                   | ☐    |
| U-05 | Konsole (F12) prüfen                                                      | keine roten Fehler beim Laden der Startseite                                                   | ☐    |

### 1.4 Auslieferungszustand wiederherstellen

Im Server-Fenster **Strg+C**, dann den Startbefehl wiederholen und die Seite neu laden. Das ist vor
Abschnitt D, vor G und vor L sinnvoll, damit die erwarteten Zahlen stimmen.

---

## 2. Referenzdaten

Diese Werte dienen in vielen Testfällen als Erwartung.

| Dataset       | Zeilen | Zeitspalte     | Zeitraum                | Gespeicherte Metriken                  |
| ------------- | -----: | -------------- | ----------------------- | -------------------------------------- |
| `sales`       |  5.000 | `order_date`   | 30.06.2024 – 29.06.2026 | Count, Total revenue, Avg. order value |
| `web_traffic` | 32.400 | `ts`           | 01.04.2026 – 29.06.2026 | Total visits, Avg. bounce rate         |
| `employees`   |    300 | `hire_date`    | 2015 – 2026             | Headcount, Avg. salary                 |
| `inventory`   |    240 | `last_restock` | 30.04.2026 – 29.06.2026 | Total stock                            |

| Kennzahl (`sales`)                              | Wert                                                         |
| ----------------------------------------------- | ------------------------------------------------------------ |
| Gesamtumsatz (alle Zeilen)                      | 4.603.919,88 €                                               |
| Positionen je Region                            | EMEA 1.680, AMER 1.545, APAC 1.113, LATAM 662                |
| Positionen je Kanal                             | Online 2.505, Retail 1.757, Partner 693, ohne Kanal (`∅`) 45 |
| Retouren (`is_returned` wahr)                   | 279                                                          |
| Länder                                          | 15; AMER nur United States (789) und Canada (756)            |
| Umsatzreihenfolge der Regionen                  | EMEA > AMER > APAC > LATAM                                   |
| Big Number „Total Revenue“ (Monat, Vergleich 1) | 247.055,61 € im Juni 2026, +11,7 % ggü. Mai 2026             |

| Kennzahl (andere Datasets)   | Wert                                                                  |
| ---------------------------- | --------------------------------------------------------------------- |
| `web_traffic` Besuche gesamt | 615.315; desktop 307.428, mobile 246.285, tablet 61.602               |
| `employees` je Abteilung     | HR 62, Support 53, Engineering 50, Sales 47, Marketing 46, Finance 42 |
| `inventory` Gesamtbestand    | 65.064 Stück                                                          |

| Zeitbereich (heute = 30.06.2026) | Aufgelöstes Intervall         |
| -------------------------------- | ----------------------------- |
| Letzter Tag                      | `2026-06-29 ≤ t < 2026-06-30` |
| Letzte Woche                     | `2026-06-23 ≤ t < 2026-06-30` |
| Letzter Monat                    | `2026-05-30 ≤ t < 2026-06-30` |
| Letztes Quartal                  | `2026-03-30 ≤ t < 2026-06-30` |
| Letztes Jahr                     | `2025-06-30 ≤ t < 2026-06-30` |
| `6 months ago : today`           | `2025-12-30 ≤ t < 2026-06-30` |

Mitgelieferte Charts: Revenue by Region (Balken), Monthly Revenue by Region (Linie), Revenue Share by
Product Line (Torte), Total Revenue (Big Number), Revenue by Country (Tabelle), Quantity vs. Revenue
per Country (Streudiagramm), Revenue Heatmap: Region × Product Line (Heatmap), Revenue Pivot:
Region × Channel (Pivot), Daily Visits by Device (Linie), Bounce Rate by Page (Balken).

Mitgelieferte Dashboards: **Sales Overview** (`/dashboards/sales-overview`, 8 Charts, 2 Textblöcke,
Filter Region, Zeitraum, Time Grain), **Web Traffic** (`/dashboards/web-traffic`, Auto-Refresh 30 s),
**Leeres Dashboard** (`/dashboards/empty`, Entwurf).

---

## A. Rahmen der App

| Nr.  | Schritte                                                                                      | Erwartetes Ergebnis                                                                                                                                          | Erg. |
| ---- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| A-01 | Navigation links: nacheinander Start, Datasets, Charts, Chart-Builder, Dashboards, Spielwiese | Jede Seite öffnet sich; der aktive Eintrag ist hervorgehoben; Adresse ändert sich passend (`/datasets`, `/charts`, `/explore`, `/dashboards`, `/playground`) | ☐    |
| A-02 | Kacheln der Startseite anklicken                                                              | Jede Kachel führt in den genannten Bereich                                                                                                                   | ☐    |
| A-03 | Kopfzeile: **EN** wählen                                                                      | Alle Texte englisch; Zahlen im englischen Format (`1,234.56`)                                                                                                | ☐    |
| A-04 | Seite neu laden (F5)                                                                          | Sprache bleibt Englisch                                                                                                                                      | ☐    |
| A-05 | Zurück auf **DE**                                                                             | Alle Texte deutsch, keine Schlüssel wie `qd.explore…` sichtbar                                                                                               | ☐    |
| A-06 | Mond-Symbol: Dunkelmodus an, Seite neu laden, wieder aus                                      | Hintergrund, Navigation, Tabellen dunkel; Zustand nach Neuladen wie gewählt (oder wie im Handbuch beschrieben); Texte gut lesbar                             | ☐    |
| A-07 | Fenster auf etwa 500 px Breite verkleinern                                                    | Navigation verschwindet, ☰-Symbol öffnet sie als Overlay                                                                                                    | ☐    |
| A-08 | Unbekannte Adresse `http://localhost:9000/gibtesnicht`                                        | Fehlerseite der App statt leerer Seite                                                                                                                       | ☐    |

---

## B. Datasets

### B.1 Liste

| Nr.  | Schritte                                                        | Erwartetes Ergebnis                                                                  | Erg. |
| ---- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---- |
| B-01 | **Datasets** öffnen                                             | 4 Datasets: `employees`, `inventory`, `sales`, `web_traffic` (nach Name aufsteigend) | ☐    |
| B-02 | Suche „SAL“                                                     | nur `sales` (Groß-/Kleinschreibung egal); Netzwerk: Filter `ct` im Parameter `q`     | ☐    |
| B-03 | Suche „b_“                                                      | nur `web_traffic` (`_` ist kein Platzhalter)                                         | ☐    |
| B-04 | Suche leeren, Filter **Datenbank** = `warehouse`                | nur `inventory`                                                                      | ☐    |
| B-05 | Datenbank = `analytics`                                         | `employees`, `sales`, `web_traffic`                                                  | ☐    |
| B-06 | Filter zurücksetzen; Spaltenkopf **Name** zweimal klicken       | Reihenfolge kehrt sich um; zweiter Klick wieder aufsteigend                          | ☐    |
| B-07 | Nach weiteren Spalten sortieren (z. B. Spaltenanzahl, Geändert) | Sortierung wechselt, Pfeil am Spaltenkopf zeigt die Richtung                         | ☐    |
| B-08 | **Zeilen pro Seite** auf den kleinsten Wert stellen, blättern   | Pfeile blättern; Anzeige „1–n von 4“ stimmt                                          | ☐    |
| B-09 | Aktions-Symbol bei `sales`                                      | Chart-Builder mit Dataset `sales`; ohne Änderung verlassen fragt nicht nach          | ☐    |

### B.2 Detailansicht `sales`

| Nr.  | Schritte                                                         | Erwartetes Ergebnis                                                                                | Erg. |
| ---- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---- |
| B-10 | Name `sales` anklicken                                           | Detailansicht: links Spalten, rechts Rohdaten                                                      | ☐    |
| B-11 | Spaltenliste prüfen                                              | 10 Spalten mit Typ-Symbol (`#`, `ABC`, Uhr, Schalter), technischem Typ und Eigenschaften           | ☐    |
| B-12 | `order_id` ansehen                                               | **nicht** gruppierbar, aber filterbar                                                              | ☐    |
| B-13 | `order_date` ansehen                                             | zeitlich; ist die Zeitspalte des Datasets                                                          | ☐    |
| B-14 | Reiter **Metriken**                                              | Count (`COUNT(*)`), Total revenue (`SUM(revenue)`, Format Euro), Avg. order value (`AVG(revenue)`) | ☐    |
| B-15 | Datenvorschau ansehen                                            | 100 Zeilen je Seite; Gesamtzahl **5.000** und Abfragezeit über der Tabelle                         | ☐    |
| B-16 | Blättern in der Vorschau                                         | nächste 100 Zeilen; Netzwerk: neue Anfrage mit `row_offset`                                        | ☐    |
| B-17 | **Filter hinzufügen**: `region` gleich `EMEA`                    | Gesamtzahl **1.680**; nur EMEA-Zeilen                                                              | ☐    |
| B-18 | Zweiten Filter: `is_returned` ist wahr                           | Gesamtzahl kleiner als 1.680, nur Retouren aus EMEA                                                | ☐    |
| B-19 | Filter entfernen, **Zeitbereich** = Letzter Monat                | nur Zeilen vom 30.05. bis 29.06.2026                                                               | ☐    |
| B-20 | **Chart aus Dataset erstellen** (oben rechts)                    | Chart-Builder mit `sales`                                                                          | ☐    |
| B-21 | Detailansicht von `web_traffic`, `employees`, `inventory` öffnen | Zeilenzahl 32.400, 300 bzw. 240; Metriken laut [Referenzdaten](#2-referenzdaten)                   | ☐    |
| B-22 | Adresse `/datasets/99` öffnen                                    | verständliche Meldung „nicht gefunden“, keine leere Seite                                          | ☐    |

---

## C. Chart-Liste

Die verändernden Testfälle (Duplizieren, Löschen) stehen am Ende.

| Nr.  | Schritte                                                                    | Erwartetes Ergebnis                                                                       | Erg. |
| ---- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---- |
| C-01 | **Charts** öffnen                                                           | 10 Charts; Spalten Name (mit Beschreibung), Visualisierung, Dataset, Dashboards, Geändert | ☐    |
| C-02 | Suche „revenue“                                                             | nur Charts mit „revenue“ im Namen (Groß-/Kleinschreibung egal)                            | ☐    |
| C-03 | Filter **Visualisierung** = Linie                                           | Monthly Revenue by Region, Daily Visits by Device                                         | ☐    |
| C-04 | zusätzlich **Dataset** = `web_traffic`                                      | nur Daily Visits by Device (Filter kombinieren sich)                                      | ☐    |
| C-05 | Filter zurücksetzen; nach Name, Visualisierung, Dataset, Geändert sortieren | Sortierung je Spalte auf- und absteigend                                                  | ☐    |
| C-06 | Spalte **Dashboards**                                                       | Charts aus Sales Overview und Web Traffic zeigen 1                                        | ☐    |
| C-07 | Namen „Revenue by Region“ anklicken                                         | Chart-Builder mit diesem Chart; Name in der Kopfzeile                                     | ☐    |
| C-08 | Zurück, Stift-Symbol desselben Charts                                       | wie C-07                                                                                  | ☐    |
| C-09 | **Neuer Chart**                                                             | leerer Chart-Builder, „Unbenannter Chart“                                                 | ☐    |
| C-10 | Download-Symbol bei „Revenue by Region“                                     | CSV-Datei `revenue-by-region_<JJJJMMTT-hhmmss>.csv` (Inhalt prüft [J](#j-csv-export))     | ☐    |
| C-11 | **Duplizieren** bei „Revenue by Region“                                     | sofort neuer Eintrag „Kopie von Revenue by Region“, Dashboards = 0                        | ☐    |
| C-12 | **Löschen** bei der Kopie → Nachfrage mit **Abbrechen**                     | Chart bleibt                                                                              | ☐    |
| C-13 | **Löschen** bei der Kopie → bestätigen                                      | Kopie verschwindet; Netzwerk `DELETE /api/v1/chart/<id>` → 200 `{"message":"OK"}`         | ☐    |
| C-14 | Leere Suche „xyz“                                                           | verständlicher Leerzustand statt leerer Tabelle                                           | ☐    |

---

## D. Chart-Builder

Vor diesem Abschnitt den Server neu starten ([1.4](#14-auslieferungszustand-wiederherstellen)).
Wenn nicht anders angegeben, gilt Dataset `sales`, Zeitbereich „Kein Filter“.

### D.1 Öffnen und Aufbau

| Nr.   | Schritte                                                                | Erwartetes Ergebnis                                                                                                                                                                                                   | Erg. |
| ----- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| D-001 | Navigation **Chart-Builder**                                            | neuer Chart, Dataset noch zu wählen; Kopfzeile „Unbenannter Chart“                                                                                                                                                    | ☐    |
| D-002 | **Charts → Neuer Chart**                                                | wie D-001                                                                                                                                                                                                             | ☐    |
| D-003 | **Datasets** → Aktions-Symbol `sales`                                   | neuer Chart mit `sales`                                                                                                                                                                                               | ☐    |
| D-004 | **Charts** → Name eines Charts                                          | bestehender Chart mit allen gespeicherten Einstellungen; Vorschau lädt                                                                                                                                                | ☐    |
| D-005 | Dashboard Sales Overview → Kachel-Menü ⋮ → **Im Builder öffnen**        | bestehender Chart im Builder                                                                                                                                                                                          | ☐    |
| D-006 | Aufbau prüfen                                                           | Kopfzeile (Name, CSV exportieren, Speichern), links Dataset mit Metriken/Spalten, Mitte Galerie und Einstellungen (Reiter Daten/Anpassen), rechts Vorschau mit Chart aktualisieren und Reitern Ergebnis/Query/Samples | ☐    |
| D-007 | Adresse eines geöffneten Charts direkt aufrufen (`/explore?chart=<id>`) | derselbe Chart lädt                                                                                                                                                                                                   | ☐    |
| D-008 | Adresse `/explore?dataset=1`                                            | neuer Chart mit Dataset `sales`                                                                                                                                                                                       | ☐    |
| D-009 | Adresse `/explore?chart=9999`                                           | verständliche Meldung, dass der Chart nicht existiert                                                                                                                                                                 | ☐    |

### D.2 Dataset wählen und wechseln

| Nr.   | Schritte                                                                                                                 | Erwartetes Ergebnis                                                                                                                          | Erg. |
| ----- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| D-010 | Neuer Chart: Feld **Dataset wählen** öffnen, „traf“ tippen                                                               | Liste ist durchsuchbar, zeigt `web_traffic`                                                                                                  | ☐    |
| D-011 | `sales` wählen                                                                                                           | links erscheinen 3 Metriken und die Spalten mit Typ-Symbolen                                                                                 | ☐    |
| D-012 | Suchfeld der linken Liste: „rev“                                                                                         | nur passende Metriken/Spalten (`revenue`, Total revenue)                                                                                     | ☐    |
| D-013 | Balken mit X-Achse `region`, Metrik Total revenue, Filter `channel` gleich Online; dann Dataset auf `inventory` wechseln | Hinweis „Dataset gewechselt – inkompatible Einstellungen wurden zurückgesetzt: …“ nennt die zurückgesetzten Felder (Metrik, X-Achse, Filter) | ☐    |
| D-014 | Zurück auf `sales`, Balken mit X-Achse `product_line`, dann Dataset `inventory`                                          | `product_line` bleibt als X-Achse erhalten (gibt es in beiden Datasets)                                                                      | ☐    |

### D.3 Galerie und Typwechsel

| Nr.   | Schritte                                                                                 | Erwartetes Ergebnis                                                                                                       | Erg. |
| ----- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---- |
| D-020 | Galerie ansehen                                                                          | 8 Typen: Tabelle, Big Number, Balken, Linie, Torte, Streudiagramm, Heatmap, Pivot-Tabelle; der gewählte ist hervorgehoben | ☐    |
| D-021 | Kachel **Markdown**                                                                      | ausgegraut, nicht wählbar; Hinweis auf Dashboards                                                                         | ☐    |
| D-022 | Balken mit Metriken Count und Total revenue → Typ **Big Number**                         | Metrik = Count (die erste)                                                                                                | ☐    |
| D-023 | Tabelle (aggregiert) mit Dimensionen `region`, `country` → Typ **Balken**                | X-Achse `region`, Dimension für Serien `country`                                                                          | ☐    |
| D-024 | Balken mit Metriken `SUM(quantity)` und `SUM(revenue)` → **Streudiagramm**               | X-Metrik `SUM(quantity)`, Y-Metrik `SUM(revenue)`                                                                         | ☐    |
| D-025 | Mit Filter `region` = EMEA und Zeitbereich Letztes Jahr zwischen mehreren Typen wechseln | Filter und Zeitbereich bleiben erhalten                                                                                   | ☐    |
| D-026 | Farbschema „Kräftig“ und Zahlenformat setzen, Typ wechseln                               | Darstellungsoptionen bleiben, sofern der neue Typ sie anbietet                                                            | ☐    |
| D-027 | Nach jedem Typwechsel                                                                    | Vorschau gilt als veraltet, bis **Chart aktualisieren** geklickt wird                                                     | ☐    |

### D.4 Pflichtfelder, Validierung, Ausführen

| Nr.   | Schritte                                                                      | Erwartetes Ergebnis                                                                                                                                                  | Erg. |
| ----- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| D-030 | Neuer Chart `sales`, Typ Balken, nichts ausfüllen                             | Pflichtfelder mit `*`; rote Meldung unter X-Achse und Metriken; **Chart aktualisieren** gesperrt; Vorschau: „Bitte zuerst die markierten Einstellungen korrigieren.“ | ☐    |
| D-031 | X-Achse `region`, Metrik Total revenue                                        | Meldungen verschwinden, Knopf wird aktiv                                                                                                                             | ☐    |
| D-032 | **Chart aktualisieren** klicken                                               | Balken für 4 Regionen; Netzwerk `POST /api/v1/chart/data` → 200 mit `result[0].data`                                                                                 | ☐    |
| D-033 | Unter dem Chart                                                               | Anzahl der Ergebniszeilen (4) und Abfragezeit                                                                                                                        | ☐    |
| D-034 | Im Reiter Daten eine Einstellung ändern (z. B. Zeilenlimit)                   | Chart wird blass, Knopf gelb, Hinweis auf veraltete Vorschau                                                                                                         | ☐    |
| D-035 | Cursor in ein Textfeld (z. B. Achsentitel oder Filterwert), **Strg+Enter**    | Abfrage läuft, Chart aktualisiert; Eingabe geht nicht verloren                                                                                                       | ☐    |
| D-036 | Im Reiter **Anpassen** etwas ändern (z. B. Werte anzeigen)                    | Wirkung **sofort**, kein neuer Request im Netzwerk-Reiter, Vorschau bleibt aktuell                                                                                   | ☐    |
| D-037 | Mehrmals schnell hintereinander auf **Chart aktualisieren** klicken           | Netzwerk: ältere Anfragen werden abgebrochen (canceled), am Ende zeigt der Chart das letzte Ergebnis                                                                 | ☐    |
| D-038 | Filter so setzen, dass nichts übrig bleibt (`region` gleich `XYZ`), ausführen | Leerzustand „Keine Ergebnisse“ statt Fehler                                                                                                                          | ☐    |

### D.5 Metriken

| Nr.   | Schritte                                                                               | Erwartetes Ergebnis                                                                    | Erg. |
| ----- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---- |
| D-040 | Tabelle (aggregiert): **+ Metrik hinzufügen** → Reiter **Gespeichert** → Total revenue | Chip „Total revenue“; nach Ausführen Euro-Format aus der gespeicherten Metrik          | ☐    |
| D-041 | Gespeicherte Metrik Count aus der linken Liste auf das Feld **Metriken** ziehen        | Chip „Count“ wird angefügt                                                             | ☐    |
| D-042 | Spalte `quantity` aus der linken Liste auf **Metriken** ziehen                         | neue Metrik `SUM(quantity)` (Zahlenspalte → SUM)                                       | ☐    |
| D-043 | Spalte `country` auf **Metriken** ziehen                                               | neue Metrik `COUNT_DISTINCT(country)` (Textspalte)                                     | ☐    |
| D-044 | **+ Metrik hinzufügen** → Reiter **Einfach** → Spalte `quantity`                       | Aggregat vorbelegt mit `SUM`; Auswahl bietet COUNT, COUNT_DISTINCT, SUM, AVG, MIN, MAX | ☐    |
| D-045 | Spalte `country` wählen                                                                | Aggregat vorbelegt mit `COUNT_DISTINCT`; nur COUNT und COUNT_DISTINCT wählbar          | ☐    |
| D-046 | Spalte `order_date` bzw. `is_returned` wählen                                          | nur COUNT und COUNT_DISTINCT                                                           | ☐    |
| D-047 | Eintrag **COUNT(\*) – alle Zeilen** wählen, ohne Bezeichnung speichern                 | Chip `COUNT(*)`; Ergebnis über alle Zeilen = 5.000                                     | ☐    |
| D-048 | `unit_price` mit `AVG`, Bezeichnung „Ø Stückpreis“                                     | Chip und Spaltenkopf zeigen „Ø Stückpreis“                                             | ☐    |
| D-049 | `revenue` mit `MAX`, ohne Bezeichnung                                                  | automatische Bezeichnung `MAX(revenue)`; Wert 2.747,00 (größte Position)               | ☐    |
| D-050 | `revenue` mit `MIN`                                                                    | 47,04                                                                                  | ☐    |
| D-051 | `country` mit `COUNT_DISTINCT`, ohne Dimension                                         | 15                                                                                     | ☐    |
| D-052 | Auf den Namen eines Chips klicken, Aggregat ändern, speichern                          | Chip geändert; Vorschau veraltet                                                       | ☐    |
| D-053 | × im Chip                                                                              | Metrik entfernt                                                                        | ☐    |
| D-054 | Chip mit der Maus an eine andere Position ziehen                                       | Reihenfolge geändert; nach Ausführen entspricht die Spaltenreihenfolge der Tabelle     | ☐    |
| D-055 | Chip mit Tab fokussieren, **Alt+→** und **Alt+←**                                      | Chip wandert nach rechts bzw. links                                                    | ☐    |
| D-056 | Zweimal die gespeicherte Metrik Count hinzufügen                                       | Meldung „Doppelte Bezeichnung „Count““ (Anzeigename); Ausführen gesperrt               | ☐    |
| D-057 | Eine der beiden mit eigener Bezeichnung versehen (z. B. Einfach `COUNT(*)` „Anzahl 2“) | Meldung verschwindet                                                                   | ☐    |
| D-058 | Metrik-Editor öffnen und mit **Escape** bzw. **Abbrechen** schließen                   | keine Änderung am Chip                                                                 | ☐    |

### D.6 Dimensionen, Achsen, Serien

| Nr.   | Schritte                                                         | Erwartetes Ergebnis                                                  | Erg. |
| ----- | ---------------------------------------------------------------- | -------------------------------------------------------------------- | ---- |
| D-060 | Tabelle: Feld **Dimensionen** öffnen                             | nur gruppierbare Spalten; `order_id` fehlt                           | ☐    |
| D-061 | Spalte `channel` aus der linken Liste auf **Dimensionen** ziehen | Dimension wird gesetzt                                               | ☐    |
| D-062 | Tabelle mit Dimension `channel`, Metrik Count, ausführen         | 4 Zeilen: Online 2.505, Retail 1.757, Partner 693, `∅` 45            | ☐    |
| D-063 | Balken: X-Achse-Auswahl öffnen                                   | zeitliche Spalten werden bevorzugt angeboten; `order_date` vorhanden | ☐    |
| D-064 | Balken mit X-Achse `region`, **Dimension für Serien** `channel`  | je Region gruppierte Balken je Kanal, Legende mit Kanälen            | ☐    |
| D-065 | Pivot: Zeilen `region`, Spalten `region`                         | Meldung: Zeilen und Spalten dürfen sich nicht überschneiden          | ☐    |

### D.7 Sortierung, Zeilenlimit, Serienlimit

| Nr.   | Schritte                                                                                                                  | Erwartetes Ergebnis                                                              | Erg. |
| ----- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ---- |
| D-070 | Balken X-Achse `region`, Metrik Total revenue, **Sortierung** Total revenue absteigend                                    | EMEA, AMER, APAC, LATAM                                                          | ☐    |
| D-071 | Pfeil der Sortierung auf aufsteigend                                                                                      | LATAM, APAC, AMER, EMEA                                                          | ☐    |
| D-072 | Tabelle Dimension `country`, Metrik Total revenue, Sortierung absteigend, **Zeilenlimit** 10                              | 10 Länder, umsatzstärkstes zuerst (Top 10)                                       | ☐    |
| D-073 | Sortierung nach Spalte `country` statt Metrik                                                                             | alphabetisch                                                                     | ☐    |
| D-074 | Sortierung nach einer Metrik, die **nicht** ausgewählt ist (z. B. Count bei Metrik Total revenue)                         | Ausführung funktioniert; Count erscheint nicht im Ergebnis                       | ☐    |
| D-075 | Auswahl **Zeilenlimit** öffnen                                                                                            | Werte von 10 bis 50.000; Standard 10.000                                         | ☐    |
| D-076 | Linie X-Achse `order_date` (Monat), Metrik Total revenue, Serie `country`, **Serienlimit** 3, sortiert nach Total revenue | nur 3 Linien: die umsatzstärksten Länder (United States, Canada und ein drittes) | ☐    |
| D-077 | Serienlimit 0                                                                                                             | alle 15 Länder                                                                   | ☐    |
| D-078 | Serienlimit sortiert nach Count statt Total revenue                                                                       | Auswahl der Top-Länder nach Anzahl Positionen                                    | ☐    |
| D-079 | Hilfetext unter **Serienlimit**                                                                                           | grauer Erklärungstext sichtbar                                                   | ☐    |

### D.8 Filter im Chart-Builder

Basis: Tabelle (aggregiert), Metrik Count, keine Dimension. Nach jedem Filter ausführen und den Wert
prüfen; danach den Filter wieder entfernen.

| Nr.   | Schritte (Filter)                                             | Erwartetes Ergebnis                                                                                             | Erg. |
| ----- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---- |
| D-080 | **+ Filter hinzufügen**, Spalte öffnen                        | nur filterbare Spalten, auch `order_id`                                                                         | ☐    |
| D-081 | Textspalte `region`: Operator-Liste                           | gleich, ungleich, in, nicht in, wie, wie (ohne Groß-/Kleinschreibung), nicht wie, ist leer, ist nicht leer      | ☐    |
| D-082 | Zahlspalte `quantity`: Operator-Liste                         | gleich, ungleich, größer/kleiner als, größer/kleiner oder gleich, in, nicht in, ist leer, ist nicht leer        | ☐    |
| D-083 | Ja/Nein `is_returned`: Operator-Liste                         | ist wahr, ist falsch, ist leer                                                                                  | ☐    |
| D-084 | Zeitspalte `order_date`: Operator-Liste                       | im Zeitbereich                                                                                                  | ☐    |
| D-085 | `region` gleich `EMEA`                                        | 1.680; Chip „region = EMEA“ (oder ähnlich)                                                                      | ☐    |
| D-086 | `region` ungleich `EMEA`                                      | 3.320                                                                                                           | ☐    |
| D-087 | `region` in `AMER`, `APAC` (Werte aus Vorschlagsliste)        | 2.658; Vorschlagsliste zeigt die vorhandenen Werte                                                              | ☐    |
| D-088 | `region` nicht in `AMER`, `APAC`                              | 2.342                                                                                                           | ☐    |
| D-089 | `country` wie `Ger%`                                          | nur Germany                                                                                                     | ☐    |
| D-090 | `country` wie `%an%`, Dimension `country`                     | Canada, France, Germany, Japan                                                                                  | ☐    |
| D-091 | `country` wie `ger%` (Kleinbuchstaben)                        | Count 0 (eine Zeile mit 0: ohne Dimension liefert COUNT immer eine Zeile); „wie“ beachtet Groß-/Kleinschreibung | ☐    |
| D-092 | `country` wie (ohne Groß-/Kleinschreibung) `ger%`             | Germany                                                                                                         | ☐    |
| D-093 | `country` nicht wie `%a%`, Dimension `country`                | Chile, Mexico, United Kingdom                                                                                   | ☐    |
| D-094 | `channel` ist leer                                            | 45                                                                                                              | ☐    |
| D-095 | `channel` ist nicht leer                                      | 4.955                                                                                                           | ☐    |
| D-096 | `is_returned` ist wahr                                        | 279                                                                                                             | ☐    |
| D-097 | `is_returned` ist falsch                                      | 4.721                                                                                                           | ☐    |
| D-098 | `quantity` größer als `15`, dann größer oder gleich `15`      | zweiter Wert größer als der erste                                                                               | ☐    |
| D-099 | `quantity` kleiner als `2`                                    | nur Positionen mit Menge 1                                                                                      | ☐    |
| D-100 | `quantity` in `1`, `20`                                       | Summe der Positionen mit Menge 1 oder 20                                                                        | ☐    |
| D-101 | `order_id` gleich `100001`                                    | 1                                                                                                               | ☐    |
| D-102 | `order_date` im Zeitbereich „Letzter Monat“                   | nur Positionen 30.05.–29.06.2026 (Samples prüfen)                                                               | ☐    |
| D-103 | Zwei Filter: `region` = `EMEA` **und** `is_returned` ist wahr | kleiner als 279 und kleiner als 1.680 (UND-Verknüpfung)                                                         | ☐    |
| D-104 | Chip anklicken, Wert ändern, speichern                        | Chip zeigt neuen Wert                                                                                           | ☐    |
| D-105 | × im Chip                                                     | Filter entfernt                                                                                                 | ☐    |
| D-106 | Filter-Editor ohne Wert speichern                             | Validierungsmeldung, kein leerer Filter                                                                         | ☐    |

### D.9 Zeit

| Nr.   | Schritte                                                                                  | Erwartetes Ergebnis                                                                                                      | Erg. |
| ----- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---- |
| D-110 | Neuer Chart `sales`: Abschnitt **Zeit**                                                   | Zeitspalte vorbelegt mit `order_date`, Zeitbereich „Kein Filter“                                                         | ☐    |
| D-111 | Balken mit X-Achse `region`                                                               | Feld **Time Grain** ist ausgeblendet                                                                                     | ☐    |
| D-112 | X-Achse `order_date`                                                                      | **Time Grain** erscheint; Auswahl Sekunde … Stunde, Tag, Woche, Monat, Quartal, Jahr                                     | ☐    |
| D-113 | Linie X-Achse `order_date`, Time Grain **Monat**, Metrik Total revenue, ausführen         | 25 Punkte (Juni 2024 bis Juni 2026); Juni 2024 sehr klein (2 Positionen)                                                 | ☐    |
| D-114 | Time Grain **Jahr**                                                                       | 3 Punkte (2024, 2025, 2026)                                                                                              | ☐    |
| D-115 | Time Grain **Woche**                                                                      | Wochenpunkte, die Wochen beginnen montags (Ergebnis-Reiter prüfen)                                                       | ☐    |
| D-116 | Time Grain **Quartal**                                                                    | Quartalspunkte (1.1., 1.4., 1.7., 1.10.)                                                                                 | ☐    |
| D-117 | Dataset `web_traffic`, Linie X-Achse `ts`, Time Grain **Stunde**, Zeitbereich Letzter Tag | 24 Punkte                                                                                                                | ☐    |
| D-118 | Time Grain **15 Minuten** bzw. **5 Minuten** (falls angeboten) mit `web_traffic`          | Ausführung ohne Fehler (Daten sind stündlich, also je Stunde ein Wert)                                                   | ☐    |
| D-119 | Feld **Zeitbereich** anklicken                                                            | Dialog mit vier Modi: Kein Filter, Letzte …, Erweitert, Benutzerdefiniert                                                | ☐    |
| D-120 | Modus **Letzte …**: nacheinander Tag, Woche, Monat, Quartal, Jahr                         | **Aufgelöstes Intervall** wie in den [Referenzdaten](#2-referenzdaten)                                                   | ☐    |
| D-121 | Modus **Erweitert**: Start `6 months ago`, Ende `today`                                   | `2025-12-30 ≤ t < 2026-06-30`                                                                                            | ☐    |
| D-122 | Erweitert: Start `2026-01-01`, Ende leer                                                  | offenes Ende („ab 2026-01-01“)                                                                                           | ☐    |
| D-123 | Erweitert: Start leer, Ende `2026-01-01`                                                  | offener Beginn                                                                                                           | ☐    |
| D-124 | Erweitert: Start `2 hours ago`, Ende `30 min later`                                       | Intervall um „jetzt“ (= 30.06.2026 00:00) herum                                                                          | ☐    |
| D-125 | Erweitert: Start `3 quarters ago`, Ende `1 week later`                                    | gültig; Ende 2026-07-07                                                                                                  | ☐    |
| D-126 | Erweitert: Start `yesterday`                                                              | „Ungültiger Zeitbereich“; **Übernehmen** gesperrt oder ohne Wirkung                                                      | ☐    |
| D-127 | Erweitert: Start `2026-05-01`, Ende `2026-04-01` (umgekehrt)                              | „Ungültiger Zeitbereich“                                                                                                 | ☐    |
| D-128 | Modus **Benutzerdefiniert**: Start und Ende per Kalender                                  | Intervall passt zu den gewählten Tagen                                                                                   | ☐    |
| D-129 | **Übernehmen**, ausführen                                                                 | Feld zeigt den Zeitbereich; Ergebnis nur aus dem Intervall (Samples prüfen); `from_dttm`/`to_dttm` in der Antwort passen | ☐    |
| D-130 | Zeitbereich Letztes Jahr, Feld **Zeitspalte** leeren, ausführen                           | der Server nimmt die Zeitspalte des Datasets (`order_date`); Ergebnis wie mit gesetzter Zeitspalte                       | ☐    |
| D-131 | Dialog auf kleiner Fensterhöhe (z. B. 600 px) öffnen                                      | **Übernehmen** bleibt erreichbar (scrollbar)                                                                             | ☐    |

### D.10 Reiter „Anpassen“: gemeinsame Optionen

Basis: Balken X-Achse `region`, Metrik Total revenue, Serie `channel`, ausgeführt.

| Nr.   | Schritte                                                                   | Erwartetes Ergebnis                                                                                               | Erg. |
| ----- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---- |
| D-140 | **Farbschema**: Standard, Pastell, Kräftig, Erdtöne, Monochrom             | Farben ändern sich sofort, kein neuer Request                                                                     | ☐    |
| D-141 | **Zahlenformat** `,d`                                                      | Tooltips ohne Nachkommastellen, mit Tausenderpunkt                                                                | ☐    |
| D-142 | Zahlenformat `€,.2f`                                                       | `1.234,56 €`-Darstellung in Tooltips                                                                              | ☐    |
| D-143 | Zahlenformat `.1%` mit Dataset `web_traffic`, Metrik Avg. bounce rate      | z. B. `38,0 %`                                                                                                    | ☐    |
| D-144 | Zahlenformat **Adaptiv** bei Total revenue                                 | Euro-Format der gespeicherten Metrik in Tooltips; Achse kompakt (z. B. „1,5 Mio. €“)                              | ☐    |
| D-145 | Zahlenformat frei eingeben (z. B. `$,.0f`)                                 | wird übernommen                                                                                                   | ☐    |
| D-146 | Linie mit Zeitachse: **Datumsformat** `%d.%m.%Y`, `%b %Y`, `%Y`, Adaptiv   | Achsenbeschriftung entsprechend                                                                                   | ☐    |
| D-147 | **Legende anzeigen** aus und wieder an                                     | Legende verschwindet bzw. erscheint                                                                               | ☐    |
| D-148 | **Position der Legende** oben, unten, links, rechts                        | Legende wandert; Diagrammfläche passt sich an                                                                     | ☐    |
| D-149 | Gespeicherten Chart öffnen, **Titel anzeigen** aus- und wieder einschalten | Name über der Vorschau verschwindet und erscheint wieder; im Dashboard bleibt die Kachel-Kopfzeile bei „aus“ leer | ☐    |
| D-150 | Nach jeder Änderung im Netzwerk-Reiter                                     | **keine** neue Anfrage `chart/data`                                                                               | ☐    |

### D.11 Tabelle

| Nr.   | Schritte                                                                                                                                                               | Erwartetes Ergebnis                                                                                                                  | Erg. |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| D-160 | Typ Tabelle, **Abfragemodus** Aggregiert, Dimensionen `region`, `country`, Metriken Count und Total revenue                                                            | 15 Zeilen                                                                                                                            | ☐    |
| D-161 | Spaltenkopf in der Vorschau anklicken                                                                                                                                  | Sortierung im Client (auf/ab), kein neuer Request                                                                                    | ☐    |
| D-162 | Metrik-Spalten ansehen                                                                                                                                                 | rechtsbündig, Anzeigenamen der gespeicherten Metriken                                                                                | ☐    |
| D-163 | **Seitengröße**: Alle, 10, 25, 50, 100                                                                                                                                 | Blättern bzw. alle Zeilen; Standard 25                                                                                               | ☐    |
| D-164 | **Spaltenbreite (px)** 120, dann 40 und 600, dann leer                                                                                                                 | feste Breiten; leer = automatisch                                                                                                    | ☐    |
| D-165 | **Summenzeile anzeigen**                                                                                                                                               | Zeile „Summe“: Count 5.000, Total revenue 4.603.919,88 €; Netzwerk: zweite Abfrage ohne Gruppierung                                  | ☐    |
| D-166 | Metrik Avg. order value hinzufügen, Summenzeile an                                                                                                                     | Summe der Avg.-Spalte ist der echte Durchschnitt aller Zeilen (≈ 920,78 €), nicht der Mittelwert der Länder                          | ☐    |
| D-167 | **Zahlenformat je Metrik**: Count `,d`, Total revenue `€,.0f`                                                                                                          | je Spalte eigenes Format; gewinnt gegen das Chart-Format                                                                             | ☐    |
| D-168 | **Bedingte Formatierung**: Total revenue `>` 400000 → grün                                                                                                             | die beiden AMER-Länder grün hinterlegt, Textfarbe gut lesbar                                                                         | ☐    |
| D-169 | weitere Regeln mit `<`, `>=`, `<=`, `==`                                                                                                                               | jeweils passende Zellen gefärbt                                                                                                      | ☐    |
| D-170 | **Abfragemodus** Rohdaten, Spalten `order_id`, `order_date`, `country`, `revenue`; Filter `is_returned` ist wahr und `revenue` > 2000; Sortierung `revenue` absteigend | Einzelzeilen der teuren Retouren, größte zuerst                                                                                      | ☐    |
| D-171 | Rohdaten ohne Spalten                                                                                                                                                  | Pflichtfehler „mindestens eine Spalte“                                                                                               | ☐    |
| D-172 | Rohdaten, Spalten alle, Zeilenlimit 10.000, ohne Filter                                                                                                                | mehr als 500 Zeilen: virtuelles Scrollen flüssig                                                                                     | ☐    |
| D-173 | **Serverseitige Paginierung** an, Seitengröße 25, ausführen und blättern                                                                                               | je Seite neue Anfrage mit `row_offset` und `row_limit` = 26; Anzeige „1–25“ ohne Gesamtzahl; Sortieren per Spaltenkopf nicht möglich | ☐    |
| D-174 | Hilfetext unter **Serverseitige Paginierung**                                                                                                                          | sichtbar                                                                                                                             | ☐    |
| D-175 | Aggregiert ohne Metrik                                                                                                                                                 | Pflichtfehler; Ausführen gesperrt                                                                                                    | ☐    |

### D.12 Big Number

| Nr.   | Schritte                                                                                                                          | Erwartetes Ergebnis                                                    | Erg. |
| ----- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---- |
| D-180 | Typ Big Number, Metrik Total revenue, **Trend anzeigen** an, Time Grain **Monat**, **Vergleichsperioden** 1, Zahlenformat `€,.2f` | große Zahl 247.055,61 €, „+11,7 %“ ggü. Vorperiode, grün; Sparkline    | ☐    |
| D-181 | Time Grain Standard prüfen (neuer Chart)                                                                                          | Tag                                                                    | ☐    |
| D-182 | Vergleichsperioden 12                                                                                                             | Vergleich mit Juni 2025                                                | ☐    |
| D-183 | Vergleichsperioden 0                                                                                                              | Validierungsfehler (mindestens 1)                                      | ☐    |
| D-184 | Trend aus                                                                                                                         | eine Zahl über den ganzen Zeitbereich: 4.603.919,88 €; keine Sparkline | ☐    |
| D-185 | **Untertitel** „Umsatz Juni“                                                                                                      | Text unter der Zahl                                                    | ☐    |
| D-186 | **Sparkline anzeigen** aus                                                                                                        | keine Verlaufslinie                                                    | ☐    |
| D-187 | **Erhöhung ist gut** aus                                                                                                          | +11,7 % erscheint rot                                                  | ☐    |
| D-188 | Fenster/Vorschau schmal ziehen                                                                                                    | Schriftgröße der Zahl passt sich an                                    | ☐    |
| D-189 | Zwei Metriken versuchen                                                                                                           | nur genau eine möglich bzw. Fehler „genau eine“                        | ☐    |
| D-190 | Hilfetext unter **Vergleichsperioden**                                                                                            | sichtbar                                                               | ☐    |

### D.13 Balken

| Nr.   | Schritte                                                      | Erwartetes Ergebnis                                                           | Erg. |
| ----- | ------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---- |
| D-200 | X-Achse `region`, Metrik Total revenue, Sortierung absteigend | EMEA, AMER, APAC, LATAM (wie Beispiel „Revenue by Region“)                    | ☐    |
| D-201 | **Orientierung** horizontal                                   | liegende Balken, Kategorien links                                             | ☐    |
| D-202 | Serie `channel`, **Stapeln** Aus / Gestapelt / 100 %          | nebeneinander / übereinander / je Kategorie auf 100 % normiert                | ☐    |
| D-203 | **Werte anzeigen**                                            | Zahl an jedem Balken im Format der Metrik                                     | ☐    |
| D-204 | **Titel X-Achse**, **Titel Y-Achse**                          | Achsentitel erscheinen                                                        | ☐    |
| D-205 | **Zoom**                                                      | Schieberegler unter der Achse, Ausschnitt lässt sich vergrößern               | ☐    |
| D-206 | Metriken Count und Total revenue, Serie `channel`             | Serien heißen „Online · Count“, „Online · Total revenue“ usw.                 | ☐    |
| D-207 | Serie `channel` ohne weitere Einstellung                      | Serie `∅` (ohne Kanal) erscheint als letzte                                   | ☐    |
| D-208 | X-Achse `order_date`, Time Grain Monat                        | Kategorie-Achse mit Monaten in zeitlicher Reihenfolge                         | ☐    |
| D-209 | Tooltip über einem Balken                                     | Werte im Format der jeweiligen Metrik; keine HTML-Darstellung von Datenwerten | ☐    |
| D-210 | Viele Serien (Serie `country`): Legende                       | Legende blättert mit Pfeilen („1/2“)                                          | ☐    |

### D.14 Linie

| Nr.   | Schritte                                                                                   | Erwartetes Ergebnis                                            | Erg. |
| ----- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------- | ---- |
| D-220 | X-Achse `order_date`, Time Grain Monat, Metrik `SUM(revenue)`, Serie `region`              | 4 Linien über 25 Monate                                        | ☐    |
| D-221 | **Serientyp** Linie / Glatt / Stufe                                                        | gerade, geschwungene bzw. Treppenlinien                        | ☐    |
| D-222 | **Fläche füllen**                                                                          | Flächen unter den Linien                                       | ☐    |
| D-223 | **Stapeln** Gestapelt / 100 %                                                              | Summen bzw. Anteile                                            | ☐    |
| D-224 | **Marker**                                                                                 | Punkte an den Datenpunkten                                     | ☐    |
| D-225 | Lücken erzeugen: Filter `country` in `Chile`, `Germany`, Serie `country`, Time Grain Woche | einzelne Wochen ohne Werte                                     | ☐    |
| D-226 | **Null-Werte** Lücke / Null / Verbinden                                                    | Linie unterbrochen / fällt auf 0 / verbindet über die Lücke    | ☐    |
| D-227 | Dataset `web_traffic`, X-Achse `ts`, Tag, Metrik Total visits, Serie `device`, gestapelt   | Gesamthöhe = Summe aller Geräte (wie „Daily Visits by Device“) | ☐    |
| D-228 | Achsentitel, Zoom, Legende                                                                 | wie beim Balken                                                | ☐    |

### D.15 Torte / Donut

| Nr.   | Schritte                                                                      | Erwartetes Ergebnis                                                                                                                               | Erg. |
| ----- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| D-240 | Dimension `product_line`, Metrik Total revenue                                | 6 Stücke, größtes zuerst (**Absteigend sortieren** Standard an)                                                                                   | ☐    |
| D-241 | Zwei Dimensionen bzw. zwei Metriken versuchen                                 | nur genau eine erlaubt                                                                                                                            | ☐    |
| D-242 | **Absteigend sortieren** aus                                                  | Reihenfolge aufsteigend                                                                                                                           | ☐    |
| D-243 | **Zeilenlimit** Standard prüfen, dann 3; danach Metrik Avg. order value       | Standard 25; mit 3 die drei größten Stücke plus „Sonstige“ mit dem Rest (rund 1,79 Mio. €); bei Avg. order value nur drei Stücke, kein „Sonstige“ | ☐    |
| D-244 | **Donut** an, **Innerer Radius** 0, 40, 90                                    | Loch wächst; Standard 40                                                                                                                          | ☐    |
| D-245 | **Beschriftung**: Name, Wert, Prozent, Name und Wert, Name und Prozent, Keine | Beschriftungen entsprechend; Prozente bezogen auf die Gesamtsumme (mit Zeilenlimit 3 einschließlich „Sonstige“), zusammen 100 %                   | ☐    |
| D-246 | **Rose-Typ** Radius, Fläche, Aus                                              | Stücke unterscheiden sich im Radius                                                                                                               | ☐    |
| D-247 | **„Sonstige“ ab Rang** 5                                                      | vier größte Stücke + „Sonstige“; Hilfetext sichtbar                                                                                               | ☐    |
| D-248 | Legende Standard                                                              | rechts                                                                                                                                            | ☐    |
| D-249 | Vorschau schmaler als 760 px (mit Beschriftungen) bzw. 480 px (ohne)          | Legende rückt nach unten                                                                                                                          | ☐    |
| D-250 | Dimension `channel`                                                           | Stück `∅` für die 45 Positionen ohne Kanal                                                                                                        | ☐    |

### D.16 Streudiagramm

| Nr.   | Schritte                                                                                                | Erwartetes Ergebnis                                                         | Erg. |
| ----- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ---- |
| D-260 | X-Metrik `SUM(quantity)`, Y-Metrik `SUM(revenue)`, Entität `country`, Blasengröße Count, Serie `region` | 15 Punkte fast auf einer Geraden; United States und Canada groß rechts oben | ☐    |
| D-261 | X- und Y-Metrik identisch (gleiche Bezeichnung)                                                         | Meldung „Doppelte Bezeichnung …“                                            | ☐    |
| D-262 | Ohne Entität                                                                                            | Pflichtfehler                                                               | ☐    |
| D-263 | Ohne Blasengröße                                                                                        | alle Punkte gleich groß                                                     | ☐    |
| D-264 | **Min./Max. Symbolgröße** 5 / 60                                                                        | Größenbereich der Punkte ändert sich                                        | ☐    |
| D-265 | **Logarithmische X-/Y-Achse**                                                                           | logarithmische Skalen                                                       | ☐    |
| D-266 | Tooltip eines Punkts                                                                                    | Land, Werte mit Anzeigenamen und Formaten der Metriken                      | ☐    |
| D-267 | Achsentitel                                                                                             | erscheinen                                                                  | ☐    |

### D.17 Heatmap

| Nr.   | Schritte                                                                       | Erwartetes Ergebnis                                                        | Erg. |
| ----- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | ---- |
| D-280 | X-Achse `product_line`, Y-Achse `region`, Metrik Total revenue                 | 6 × 4 Zellen; EMEA-Zeile am dunkelsten                                     | ☐    |
| D-281 | **Farbschema (sequenziell)**: Blautöne, Grüntöne, Rottöne, Orangetöne, Viridis | Farben ändern sich sofort                                                  | ☐    |
| D-282 | **Normalisierung** Gesamte Heatmap / Zeile (x) / Spalte (y)                    | Farben relativ zur ganzen Heatmap bzw. je Zeile/Spalte; Hilfetext sichtbar | ☐    |
| D-283 | **Werte anzeigen**                                                             | Rohwerte in den Zellen (nicht normiert)                                    | ☐    |
| D-284 | Legende (visualMap)                                                            | bei „Gesamte Heatmap“ Minimum/Maximum, sonst „niedrig/hoch“                | ☐    |
| D-285 | Tooltip einer Zelle                                                            | Rohwert im Format der Metrik                                               | ☐    |
| D-286 | Dataset `employees`: X `department`, Y `level`, Metrik Avg. salary             | Engineering/Lead am dunkelsten                                             | ☐    |

### D.18 Pivot-Tabelle

| Nr.   | Schritte                                                                      | Erwartetes Ergebnis                                                                                | Erg. |
| ----- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---- |
| D-300 | Zeilen `region`, Spalten `channel`, Metrik Total revenue, Format `€,.0f`      | Kreuztabelle mit Spalte `∅`; Spalte und Zeile **Gesamt**; Netzwerk: vier Abfragen in einem Request | ☐    |
| D-301 | Gesamtsumme rechts unten                                                      | 4.603.920 € (gerundet)                                                                             | ☐    |
| D-302 | Zeilen `region`, `country` (verschachtelt)                                    | wiederholte Regionsbeschriftungen zusammengefasst                                                  | ☐    |
| D-303 | **Zwischensummen (Zeilen)** an                                                | Zwischensumme je Region                                                                            | ☐    |
| D-304 | Spalten `channel`, `is_returned`, **Zwischensummen (Spalten)**                | Zwischensummen je Kanal; Netzwerk: zusätzliche Abfragen                                            | ☐    |
| D-305 | **Zeilensummen** / **Spaltensummen** aus                                      | Gesamt-Spalte bzw. -Zeile verschwindet                                                             | ☐    |
| D-306 | Metriken Total revenue und Avg. order value, **Metriken in** Spalten / Zeilen | Metriken als innerste Spalten- bzw. Zeilenebene                                                    | ☐    |
| D-307 | Gesamt bei Avg. order value                                                   | echter Durchschnitt aller Zeilen, nicht Mittelwert der Zellen                                      | ☐    |
| D-308 | **Heatmap-Färbung**                                                           | Zellen je Metrik eingefärbt                                                                        | ☐    |
| D-309 | Ohne Zeilen                                                                   | Pflichtfehler                                                                                      | ☐    |

### D.19 Ergebnis, Query, Samples

| Nr.   | Schritte                                                       | Erwartetes Ergebnis                                                                                                                         | Erg. |
| ----- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| D-320 | Balken `region` × Total revenue ausführen, Reiter **Ergebnis** | 4 Zeilen, ungerundete Werte, technische Spaltennamen (`total_revenue`)                                                                      | ☐    |
| D-321 | Reiter **Query**                                               | echtes SQL des Servers: `SELECT "region" AS qd_c0, (SUM(revenue)) AS qd_m0 FROM "public"."sales" … GROUP BY … ORDER BY 2 DESC NULLS LAST …` | ☐    |
| D-322 | Filter `region` = `EMEA` setzen, ausführen, Query              | Bedingung mit eingesetztem Wert `'EMEA'`                                                                                                    | ☐    |
| D-323 | Linie mit Time Grain Monat, Query                              | `DATE_TRUNC('MONTH', CAST("order_date" AS TIMESTAMP))` (H2)                                                                                 | ☐    |
| D-324 | Serienlimit gesetzt, Query                                     | `JOIN (SELECT … LIMIT n) qd_top ON … IS NOT DISTINCT FROM …`                                                                                | ☐    |
| D-325 | Reiter **Samples**                                             | bis zu 100 Rohzeilen mit allen Spalten, gefiltert wie der Chart                                                                             | ☐    |
| D-326 | Samples mit Filter `channel` ist leer                          | 45 Zeilen, alle ohne Kanal                                                                                                                  | ☐    |

### D.20 Speichern, Name, ungespeicherte Änderungen

| Nr.   | Schritte                                                                                                                                     | Erwartetes Ergebnis                                                                                                                                                                  | Erg. |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| D-340 | Neuer Chart (Balken `region` × Total revenue), Kopfzeile: Namen anklicken, „Test Balken“                                                     | Name wird übernommen                                                                                                                                                                 | ☐    |
| D-341 | **Speichern**: Dialog                                                                                                                        | Felder Chart-Name \*, Beschreibung, Zu Dashboard hinzufügen (Nicht hinzufügen / Bestehendes / Neues)                                                                                 | ☐    |
| D-342 | Namen leeren                                                                                                                                 | Speichern gesperrt bzw. Pflichtmeldung                                                                                                                                               | ☐    |
| D-343 | Namen mit 251 Zeichen                                                                                                                        | Meldung (höchstens 250 Zeichen)                                                                                                                                                      | ☐    |
| D-344 | Name „Test Balken“, Beschreibung „manueller Test“, Nicht hinzufügen → Speichern                                                              | Netzwerk `POST /api/v1/chart/` → 201; Adresse enthält jetzt die Chart-ID; Chart in der Liste mit Beschreibung                                                                        | ☐    |
| D-345 | Änderung (Stapeln), **Speichern** → **Speichern (überschreiben)**                                                                            | `PUT /api/v1/chart/<id>` → 200; Chart-Liste: Geändert aktualisiert                                                                                                                   | ☐    |
| D-346 | Änderung, Speichern → **Als neuen Chart speichern** mit Name „Test Balken 2“                                                                 | neuer Chart; der erste bleibt unverändert                                                                                                                                            | ☐    |
| D-347 | Speichern mit **Bestehendes Dashboard** = Leeres Dashboard                                                                                   | Dashboard „Leeres Dashboard“ enthält den Chart unten in Größe 6 × 8 (Big Number 3 × 4)                                                                                               | ☐    |
| D-348 | Speichern mit **Neues Dashboard** „Testboard“                                                                                                | zuerst `POST /dashboard/`, dann Chart mit `dashboards: [id]`; neues Dashboard enthält den Chart                                                                                      | ☐    |
| D-349 | Bestehenden Chart erneut mit demselben Dashboard speichern                                                                                   | Chart erscheint **nicht** doppelt im Dashboard                                                                                                                                       | ☐    |
| D-350 | Ungespeicherte Änderung, dann Navigation auf **Charts**                                                                                      | Nachfrage **Bleiben** / **Verlassen**; Bleiben behält die Änderung                                                                                                                   | ☐    |
| D-351 | Wie D-350, **Verlassen**                                                                                                                     | Änderung verworfen                                                                                                                                                                   | ☐    |
| D-352 | Ungespeicherte Änderung, Browser-Zurück-Taste                                                                                                | dieselbe Nachfrage                                                                                                                                                                   | ☐    |
| D-353 | Ungespeicherte Änderung, Tab neu laden (F5)                                                                                                  | Browser-Warnung „Seite verlassen?“                                                                                                                                                   | ☐    |
| D-354 | Nach dem Speichern dieselbe Navigation                                                                                                       | keine Nachfrage                                                                                                                                                                      | ☐    |
| D-355 | „Test Balken“ in **zwei Tabs** öffnen. Tab 1: Änderung, **Speichern (überschreiben)**. Tab 2: andere Änderung, **Speichern (überschreiben)** | Tab 2: „Speichern fehlgeschlagen: Jemand anderes hat inzwischen gespeichert …“; Netzwerk `PUT` → 409; Einstellungen in Tab 2 bleiben erhalten; Tab 1 bleibt gespeichert              | ☐    |
| D-356 | Tab 2 aus D-355: **Als neuen Chart speichern**, danach Tab 2 neu laden, ändern, überschreiben                                                | Kopie wird angelegt; nach dem Neuladen gelingt das Überschreiben (200)                                                                                                               | ☐    |
| D-357 | Neuer Balken-Chart: X-Achse `order_date`, Time Grain **Tag**, Zeitbereich letzter Monat; Anpassen → Datumsformat `%b %Y`                     | Warnhinweis unter **Datumsformat** („gröber als das Zeitraster“); Chart aktualisieren bleibt möglich; ein Balken je Tag (alle mit „Jun 2026“ beschriftet), nicht ein einziger Balken |
| D-358 | Neue Torte: Dimension `country`, Metrik **Total revenue**, Zeilenlimit **10**, Beschriftung Name und Prozent                                 | 10 Länder + „Sonstige“; Netzwerk: zweite Abfrage ohne Gruppierung; Prozente ergeben zusammen 100 %                                                                                   |
| D-359 | Wie D-358 mit Metrik **Avg. order value**                                                                                                    | 10 Länder, **kein** „Sonstige“                                                                                                                                                       |
| D-360 | **Speichern** öffnen, im Feld Name **Strg+Enter** drücken                                                                                    | keine neue `/chart/data`-Abfrage; Dialog bleibt offen                                                                                                                                |
| D-361 | Tabelle Rohdaten mit **Serverseitige Paginierung**, Seitengröße 10: auf Seite 3 blättern, dann **Chart aktualisieren**                       | Tabelle bleibt auf Seite 3 (Zeilen 21–30)                                                                                                                                            |

### D.21 Fehlerfälle im Chart-Builder

| Nr.   | Schritte                                                                                             | Erwartetes Ergebnis                                                                                                                 | Erg. |
| ----- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---- |
| D-370 | Tabelle aggregiert, Dimension `region`, Ad-hoc-Metrik `COUNT(*)` mit Bezeichnung `region`, ausführen | Fehlerkarte mit der Meldung des Servers (422, „collides with a metric label“) **oder** Validierungsmeldung im Builder; kein Absturz | ☐    |
| D-371 | Server im Fenster 1 mit Strg+C stoppen, **Chart aktualisieren**                                      | Fehlerkarte (z. B. „Serverfehler (500)“) mit **Erneut versuchen**; App bleibt bedienbar                                             | ☐    |
| D-372 | Server neu starten, **Erneut versuchen**                                                             | Chart lädt wieder                                                                                                                   | ☐    |
| D-373 | Server gestoppt, **Speichern**                                                                       | Fehlermeldung „Speichern fehlgeschlagen …“; Einstellungen bleiben im Builder erhalten                                               | ☐    |

### D.22 Bedienung und Bildschirmgrößen im Chart-Builder

| Nr.   | Schritte                                                                       | Erwartetes Ergebnis                                                                       | Erg. |
| ----- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ---- |
| D-390 | Nur mit Tastatur (Tab, Pfeile, Enter, Escape) einen Balken bauen und ausführen | alle Felder, Dialoge und die Galerie erreichbar; sichtbarer Fokus                         | ☐    |
| D-391 | Fenster unter 1.024 px Breite                                                  | Bereiche untereinander; Vorschau über eigenen Reiter erreichbar                           | ☐    |
| D-392 | Dunkelmodus im Builder                                                         | Chart, Dialoge, Chips, Editoren gut lesbar                                                | ☐    |
| D-393 | Sprache EN im Builder                                                          | alle Beschriftungen, Hilfetexte und Fehlermeldungen englisch; Zahlen im englischen Format | ☐    |

---

## E. Dashboard-Liste

| Nr.  | Schritte                                                 | Erwartetes Ergebnis                                                                                                  | Erg. |
| ---- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---- |
| E-01 | **Dashboards** öffnen                                    | Karten mit Titel, Status, Beschreibung, Änderungsdatum, Anzahl Charts; Sales Overview, Web Traffic, Leeres Dashboard | ☐    |
| E-02 | Suche „traf“                                             | nur Web Traffic                                                                                                      | ☐    |
| E-03 | **Nur veröffentlichte**                                  | Leeres Dashboard (Entwurf) verschwindet                                                                              | ☐    |
| E-04 | **Sortieren nach** Titel / Zuletzt geändert              | Reihenfolge entsprechend                                                                                             | ☐    |
| E-05 | Umschalter Kacheln ↔ Liste, Seite neu laden              | Ansicht bleibt wie gewählt                                                                                           | ☐    |
| E-06 | Titel einer Karte bzw. **Öffnen**                        | Dashboard-Ansicht                                                                                                    | ☐    |
| E-07 | **Bearbeiten** (Stift)                                   | Dashboard direkt im Bearbeitungsmodus                                                                                | ☐    |
| E-08 | **Neues Dashboard**: Titel leer                          | Pflichtmeldung                                                                                                       | ☐    |
| E-09 | Slug `Vertrieb EMEA`                                     | Meldung: nur Kleinbuchstaben, Ziffern, Bindestriche                                                                  | ☐    |
| E-10 | Slug `sales-overview` (bereits vergeben)                 | Meldung zum bereits vergebenen Slug am Feld bzw. im Dialog; Netzwerk: 409                                            | ☐    |
| E-11 | Titel „Manueller Test“, Slug `manueller-test`, Speichern | Dashboard öffnet sich leer im Bearbeitungsmodus; Adresse `/dashboards/manueller-test`                                | ☐    |
| E-12 | **Duplizieren** bei Sales Overview                       | „Kopie von Sales Overview“ als Entwurf mit gleichem Layout und gleichen Filtern                                      | ☐    |
| E-13 | **Veröffentlichung umschalten** bei der Kopie (zweimal)  | Status wechselt Entwurf → Veröffentlicht → Entwurf                                                                   | ☐    |
| E-14 | **Löschen** bei der Kopie, bestätigen                    | Kopie weg; die Charts existieren weiter in der Chart-Liste                                                           | ☐    |

---

## F. Dashboard ansehen

Basis: **Sales Overview**.

| Nr.  | Schritte                                                                                                | Erwartetes Ergebnis                                                                                                        | Erg. |
| ---- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---- |
| F-01 | `/dashboards/sales-overview` öffnen                                                                     | Titel, Beschreibung, 8 Charts, 2 Textblöcke, Filterleiste mit Region, Zeitraum, Time Grain                                 | ☐    |
| F-02 | `/dashboards/<id>` statt Slug                                                                           | dasselbe Dashboard                                                                                                         | ☐    |
| F-03 | Netzwerk beim Öffnen                                                                                    | `GET /dashboard/sales-overview` und `GET /dashboard/sales-overview/charts` parallel; höchstens 6 `chart/data` gleichzeitig | ☐    |
| F-04 | Fenster niedrig, nach unten scrollen                                                                    | Charts weiter unten laden erst beim Hinscrollen („Wird geladen …“)                                                         | ☐    |
| F-05 | Zahlen prüfen                                                                                           | Revenue by Region: EMEA > AMER > APAC > LATAM; Total Revenue 247.055,61 € +11,7 %                                          | ☐    |
| F-06 | **Jetzt aktualisieren** (⟳)                                                                             | alle sichtbaren Charts laden neu; Netzwerk: `force: true`; „Zuletzt aktualisiert: hh:mm:ss“                                | ☐    |
| F-07 | Menü ⋮ → **Alle neu laden**                                                                             | alle Charts laden neu                                                                                                      | ☐    |
| F-08 | Menü ⋮ → **Vollbild**, dann Escape                                                                      | Navigation und Browserleisten ausgeblendet; Escape beendet                                                                 | ☐    |
| F-09 | Pfeil `‹` an der Filterleiste                                                                           | Leiste klappt ein und aus                                                                                                  | ☐    |
| F-10 | Kachel-Menü ⋮ → **Neu laden**                                                                           | nur diese Kachel lädt neu                                                                                                  | ☐    |
| F-11 | Kachel-Menü → **Daten anzeigen**                                                                        | Dialog mit den Zahlen als Tabelle                                                                                          | ☐    |
| F-12 | Kachel-Menü → **Im Builder öffnen**                                                                     | Chart im Builder                                                                                                           | ☐    |
| F-13 | Kachel-Menü → **Vollbild**                                                                              | Chart allein in großem Dialog                                                                                              | ☐    |
| F-14 | Fenster unter 600 px Breite                                                                             | alle Elemente untereinander in voller Breite; nach Vergrößern wieder das gespeicherte Raster                               | ☐    |
| F-15 | Textblöcke                                                                                              | Markdown formatiert (Überschriften, Listen, Links öffnen in neuem Tab)                                                     | ☐    |
| F-16 | Dashboard **Web Traffic** öffnen                                                                        | 2 Charts aus `web_traffic`; Auto-Refresh steht auf 30 Sekunden                                                             | ☐    |
| F-17 | Adresse `/dashboards/gibtesnicht`                                                                       | verständliche Meldung „nicht gefunden“                                                                                     | ☐    |
| F-18 | Einen Chart aus Sales Overview in der Chart-Liste löschen (nach Abschnitt G, Server danach neu starten) | Kachel verschwindet aus dem Dashboard (Backend räumt Layout, Filter-Scopes und Refresh-Ausnahmen auf)                      | ☐    |

---

## G. Dashboard bearbeiten

Basis: das in E-11 angelegte Dashboard „Manueller Test“ und Sales Overview.

### G.1 Werkzeugleiste, Entwurf, Rückgängig

| Nr.  | Schritte                                                        | Erwartetes Ergebnis                                                                                                            | Erg. |
| ---- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---- |
| G-01 | Sales Overview → **Bearbeiten**                                 | Abzeichen „Bearbeitungsmodus“, Werkzeugleiste (↶ ↷, Eigenschaften, Filter verwalten, Verwerfen, Speichern), Panel **Elemente** | ☐    |
| G-02 | Auto-Refresh vorher auf 10 s stellen, dann bearbeiten           | „Zuletzt aktualisiert“ ändert sich während der Bearbeitung nicht (pausiert)                                                    | ☐    |
| G-03 | Kachel verschieben, **Strg+Z**, **Strg+Y**, **Strg+Umschalt+Z** | Rückgängig, Wiederholen; jede abgeschlossene Bewegung ist ein Schritt                                                          | ☐    |
| G-04 | ↶ / ↷ in der Werkzeugleiste                                     | wie G-03                                                                                                                       | ☐    |
| G-05 | Änderungen machen → **Verwerfen**                               | letzter gespeicherter Stand; Bearbeitungsmodus beendet                                                                         | ☐    |
| G-06 | Änderungen machen → Navigation zu **Charts**                    | Nachfrage **Bleiben** / **Verlassen**                                                                                          | ☐    |

### G.2 Elemente hinzufügen

| Nr.  | Schritte                                                            | Erwartetes Ergebnis                                                   | Erg. |
| ---- | ------------------------------------------------------------------- | --------------------------------------------------------------------- | ---- |
| G-10 | „Manueller Test“ bearbeiten, Panel **Elemente** → Reiter **Charts** | alle Charts, durchsuchbar                                             | ☐    |
| G-11 | Suche „revenue“                                                     | gefilterte Liste                                                      | ☐    |
| G-12 | Auf „Revenue by Region“ bzw. **+** klicken                          | Kachel erscheint unten links, Größe 6 × 8                             | ☐    |
| G-13 | „Total Revenue“ (Big Number) hinzufügen                             | Größe 3 × 4                                                           | ☐    |
| G-14 | „Revenue by Region“ im Panel                                        | markiert „bereits im Dashboard“; erneutes Hinzufügen trotzdem möglich | ☐    |
| G-15 | „Revenue Heatmap“ per Ziehen an eine bestimmte Stelle des Rasters   | Kachel landet an der Ablagestelle                                     | ☐    |
| G-16 | Reiter **Layout-Elemente** → **Markdown-Text** klicken              | Textblock 4 × 4                                                       | ☐    |

### G.3 Anordnen

| Nr.  | Schritte                                                   | Erwartetes Ergebnis                                                             | Erg. |
| ---- | ---------------------------------------------------------- | ------------------------------------------------------------------------------- | ---- |
| G-20 | Kachel am Griff ⠿ ziehen                                   | Kachel wandert; andere weichen aus und rücken nach oben                         | ☐    |
| G-21 | Ecke unten rechts ziehen                                   | Größe ändert sich; nicht kleiner als 2 × 2                                      | ☐    |
| G-22 | Kachel per Tab fokussieren, **Pfeiltasten**                | Kachel verschiebt sich                                                          | ☐    |
| G-23 | **Umschalt + Pfeiltasten**                                 | Größe ändert sich                                                               | ☐    |
| G-24 | Kachel-Menü → **Titel überschreiben** „Umsatz nach Region“ | neuer Titel nur in diesem Dashboard; Chart-Liste zeigt weiter den Originalnamen | ☐    |
| G-25 | Titel-Überschreibung leeren                                | Originalname                                                                    | ☐    |
| G-26 | Kachel-Menü → **Aus Dashboard entfernen**                  | Kachel weg; Chart bleibt in der Chart-Liste                                     | ☐    |

### G.4 Textblöcke

| Nr.  | Schritte                                                                                                                              | Erwartetes Ergebnis                                                       | Erg. |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ---- |
| G-30 | Textblock doppelt anklicken bzw. Stift-Symbol                                                                                         | Editor: links Text, rechts Vorschau                                       | ☐    |
| G-31 | Text: `## Überschrift`, `### Unter`, `**fett**`, `*kursiv*`, `- Punkt`, `1. Punkt`, `` `Code` ``, Link `[Quasar](https://quasar.dev)` | Vorschau formatiert alles korrekt                                         | ☐    |
| G-32 | Einfacher Zeilenumbruch und Leerzeile                                                                                                 | Zeilenumbruch bzw. neuer Absatz                                           | ☐    |
| G-33 | `<b>fett</b><script>alert(1)</script>` eingeben                                                                                       | HTML wird als Text gezeigt bzw. entfernt; **kein** Skript wird ausgeführt | ☐    |
| G-34 | **Hintergrund** Karte / Transparent                                                                                                   | mit Rahmen bzw. direkt auf dem Hintergrund                                | ☐    |
| G-35 | Link im gespeicherten Dashboard anklicken                                                                                             | öffnet in neuem Tab                                                       | ☐    |
| G-36 | Papierkorb im Textblock                                                                                                               | Textblock entfernt                                                        | ☐    |

### G.5 Eigenschaften

| Nr.  | Schritte                                                          | Erwartetes Ergebnis                                                                                                | Erg. |
| ---- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---- |
| G-40 | **Eigenschaften**                                                 | Titel \*, Slug, Beschreibung, Veröffentlicht, Farbschema (gilt für alle Charts), Standard-Aktualisierungsintervall | ☐    |
| G-41 | Titel leeren                                                      | Pflichtmeldung                                                                                                     | ☐    |
| G-42 | Slug `web-traffic` (vergeben) → Übernehmen → Speichern            | Meldung zum bereits vergebenen Slug (409); Änderungen bleiben im Entwurf                                           | ☐    |
| G-43 | Farbschema „Erdtöne“, Übernehmen                                  | alle Charts wechseln die Farben; „Chart-Standard“ stellt die eigenen Schemata wieder her                           | ☐    |
| G-44 | Standard-Aktualisierung 1 Minute, Speichern, Dashboard neu öffnen | Auto-Refresh steht beim Öffnen auf 1 Minute                                                                        | ☐    |
| G-45 | Beschreibung ändern, **Übernehmen**, dann **Verwerfen**           | Beschreibung unverändert (gespeichert wird erst mit **Speichern**)                                                 | ☐    |
| G-46 | Alles ändern, **Speichern**                                       | `PUT /api/v1/dashboard/<id>` → 200; Ansicht zeigt die neuen Werte; nach Neuladen weiterhin da                      | ☐    |

---

## H. Native Filter

Basis: Sales Overview. Für H.3 den Bearbeitungsmodus verwenden.

### H.1 Filter verwenden

| Nr.  | Schritte                                                                | Erwartetes Ergebnis                                                                                            | Erg. |
| ---- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---- |
| H-01 | **Region** = `EMEA` wählen (noch nicht anwenden)                        | Hinweis „Änderungen noch nicht angewendet“; Charts unverändert                                                 | ☐    |
| H-02 | **Filter anwenden**                                                     | betroffene Charts laden neu; Revenue by Region zeigt nur EMEA; Netzwerk: Filter `isExtra: true` in der Abfrage | ☐    |
| H-03 | Werteliste von Region durchsuchen, zweiten Wert `APAC` dazu             | Mehrfachauswahl möglich                                                                                        | ☐    |
| H-04 | **Zeitraum** = Letztes Jahr, anwenden                                   | Charts zeigen nur 30.06.2025 – 29.06.2026                                                                      | ☐    |
| H-05 | **Time Grain** = Quartal, anwenden                                      | Monthly Revenue by Region zeigt Quartale; Total Revenue vergleicht Quartale                                    | ☐    |
| H-06 | Filter-Indikator (Trichter) eines Charts: Maus darüber bzw. fokussieren | Anzahl stimmt; Liste „Angewendete Filter“ mit Werten                                                           | ☐    |
| H-07 | **Alle zurücksetzen**                                                   | Standardwerte, sofort angewendet                                                                               | ☐    |
| H-08 | Adresse nach dem Anwenden ansehen                                       | Parameter `native_filters=…` mit den Werten                                                                    | ☐    |
| H-09 | Adresse in neuem Tab bzw. anderem Browser öffnen                        | Dashboard mit denselben Filtern (Backend: gleiche Daten für alle)                                              | ☐    |
| H-10 | Browser-Zurück nach mehreren Filteränderungen                           | springt zur vorigen Seite, nicht durch einzelne Filteränderungen                                               | ☐    |
| H-11 | Kachel-Menü → **CSV exportieren** mit aktivem Regionsfilter             | CSV enthält nur EMEA-Daten                                                                                     | ☐    |

### H.2 Wirkung auf Charts anderer Datasets

| Nr.  | Schritte                                                                                                                                 | Erwartetes Ergebnis                                                                                                                     | Erg. |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| H-20 | „Manueller Test“: Chart aus `sales` und aus `web_traffic` hinzufügen; Filter Wert auf `sales.region` anlegen (H.3), Wert `EMEA` anwenden | `sales`-Chart gefiltert; `web_traffic`-Chart unverändert, Indikator-Tooltip „Nicht auf diesen Chart anwendbar: Spalte nicht im Dataset“ | ☐    |
| H-21 | Filter Wert auf `sales.product_line` und Chart aus `inventory` (z. B. neu: Balken `warehouse` × Total stock)                             | Filter wirkt auch auf den `inventory`-Chart (gleichnamige Spalte)                                                                       | ☐    |
| H-22 | Zeitbereichs-Filter mit Chart aus `inventory` (hat Zeitspalte)                                                                           | wirkt                                                                                                                                   | ☐    |

### H.3 Filter verwalten

| Nr.  | Schritte                                                                                 | Erwartetes Ergebnis                                                                                                                                                           | Erg. |
| ---- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| H-30 | Bearbeiten → **Filter verwalten** (bzw. Zahnrad in der Filterleiste)                     | Dialog: links Filterliste, rechts Formular                                                                                                                                    | ☐    |
| H-31 | **+ Filter hinzufügen**: Name „Land“, Typ **Wert**, Dataset `sales`, Spalte `country`    | Formular zeigt Mehrfachauswahl, Ersten Wert als Default, Aufsteigend sortieren, Invertierte Auswahl, Abhängig von, Standardwert, Pflichtfilter, Beschreibung, Geltungsbereich | ☐    |
| H-32 | **Abhängig von** = Region, Speichern; in der Leiste Region = `AMER`                      | Land bietet nur Canada und United States                                                                                                                                      | ☐    |
| H-33 | Abhängig von: Auswahlliste prüfen, wenn ein Wert-Filter auf `web_traffic.page` existiert | Filter auf Spalten, die `sales` nicht hat (z. B. `page`), werden **nicht** als Elternfilter angeboten                                                                         | ☐    |
| H-34 | **Invertierte Auswahl** bei Region, Wert `EMEA`, anwenden                                | alle Regionen **außer** EMEA                                                                                                                                                  | ☐    |
| H-35 | **Mehrfachauswahl** aus                                                                  | nur ein Wert wählbar                                                                                                                                                          | ☐    |
| H-36 | **Aufsteigend sortieren** aus                                                            | Werteliste absteigend                                                                                                                                                         | ☐    |
| H-37 | **Standardwert** `EMEA`, Speichern, Dashboard neu öffnen                                 | Filter steht auf EMEA und ist angewendet                                                                                                                                      | ☐    |
| H-38 | **Ersten Wert als Default** ohne Standardwert                                            | beim Öffnen ist der erste Wert (alphabetisch) vorausgewählt und angewendet                                                                                                    | ☐    |
| H-39 | **Pflichtfilter** an, kein Standardwert, Dashboard neu öffnen                            | Charts im Geltungsbereich zeigen „Bitte Filter setzen: …“; nach Wahl und Anwenden laden sie                                                                                   | ☐    |
| H-40 | **Geltungsbereich**: Haken bei einem Chart entfernen                                     | Filter wirkt auf diesen Chart nicht mehr                                                                                                                                      | ☐    |
| H-41 | Typ **Zahlenbereich** auf `sales.quantity`                                               | Schieberegler und Min-/Max-Felder; Grenzen 1 und 20 aus den Daten; Bereich 10–20 filtert entsprechend                                                                         | ☐    |
| H-42 | Typ **Zeitbereich**                                                                      | Zeitbereichs-Dialog wie im Builder; ersetzt den Zeitbereich der Charts                                                                                                        | ☐    |
| H-43 | Typ **Time Grain**                                                                       | Auswahl Tag, Woche, Monat …; wirkt nur auf Charts mit zeitlicher Gruppierung; bei den anderen zählt der Indikator ihn nicht („Chart ohne Zeitachse“)                          | ☐    |
| H-44 | Typ **Zeitspalte**                                                                       | Auswahl zeitlicher Spalten; ersetzt die Zeitspalte                                                                                                                            | ☐    |
| H-45 | Filter löschen (Papierkorb)                                                              | verschwindet aus der Liste; abhängige Filter verlieren den Elternverweis                                                                                                      | ☐    |
| H-46 | Filter-Dialog **Speichern**, danach im Dashboard **Verwerfen**                           | Filter bleiben gespeichert (sofort per `PUT /dashboard/<id>/filters`)                                                                                                         | ☐    |
| H-47 | Filter ohne Name oder ohne Spalte speichern                                              | Speichern gesperrt                                                                                                                                                            | ☐    |

---

## I. Auto-Refresh

| Nr.  | Schritte                                                                                       | Erwartetes Ergebnis                                                                                   | Erg. |
| ---- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---- |
| I-01 | Kreispfeile in der Kopfzeile                                                                   | Nicht aktualisieren, 10 / 30 Sekunden, 1 / 5 / 30 Minuten, 1 / 6 / 12 / 24 Stunden, Benutzerdefiniert | ☐    |
| I-02 | 10 Sekunden, eine Minute warten                                                                | „Zuletzt aktualisiert“ springt etwa alle 10 s; Netzwerk: `force: true`                                | ☐    |
| I-03 | Benutzerdefiniert 5                                                                            | Meldung „mindestens 10“                                                                               | ☐    |
| I-04 | Benutzerdefiniert 15                                                                           | Takt 15 s                                                                                             | ☐    |
| I-05 | Tab wechseln (anderer Tab im Vordergrund) für 30 s, dann zurück                                | im Hintergrund keine Anfragen; beim Zurückkehren sofort eine Aktualisierung                           | ☐    |
| I-06 | Bearbeitungsmodus öffnen                                                                       | keine automatischen Anfragen                                                                          | ☐    |
| I-07 | Seite neu laden                                                                                | Auswahl zurück auf den Standard des Dashboards                                                        | ☐    |
| I-08 | Web Traffic: Standard 30 s                                                                     | aktiv beim Öffnen                                                                                     | ☐    |
| I-09 | Chart in `timed_refresh_immune_slices` (falls konfigurierbar bzw. per vorbereitetem Dashboard) | wird beim Auto-Refresh übersprungen                                                                   | ☐    |

---

## J. CSV-Export

| Nr.  | Schritte                                                                               | Erwartetes Ergebnis                                                                                    | Erg. |
| ---- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---- |
| J-01 | Chart-Builder: ungespeicherte Änderung (Filter `region` = `EMEA`), **CSV exportieren** | Datei enthält die **aktuellen** Einstellungen (nur EMEA)                                               | ☐    |
| J-02 | Chart-Liste: Download-Symbol bei „Revenue by Region“                                   | gespeicherte Einstellungen (alle Regionen)                                                             | ☐    |
| J-03 | Dashboard-Kachel: CSV mit aktivem Filter                                               | gespeicherte Einstellungen **plus** angewendete Filter                                                 | ☐    |
| J-04 | Dateiname                                                                              | `<chart-name-klein-mit-bindestrichen>_<JJJJMMTT-hhmmss>.csv`                                           | ☐    |
| J-05 | Datei im Texteditor öffnen                                                             | UTF-8 mit BOM; Komma als Trenner; CRLF; Kopfzeile = Spaltennamen; Dezimalpunkt; keine Tausendertrenner | ☐    |
| J-06 | Export einer Linie mit Zeitachse                                                       | Zeitwerte als ISO-8601 (`2026-06-01T00:00:00.000Z`)                                                    | ☐    |
| J-07 | Export der Big Number „Total Revenue“                                                  | Detaildaten je Monat, nicht nur die eine Zahl                                                          | ☐    |
| J-08 | Export der Pivot-Tabelle                                                               | Zellen (Region × Kanal), ohne Summen                                                                   | ☐    |
| J-09 | Chart mit Umlaut im Namen (Builder: „Umsatz Übersicht“), speichern, exportieren        | Dateiname korrekt (Umlaut erhalten oder sinnvoll ersetzt), Download funktioniert                       | ☐    |
| J-10 | Datei in Excel über **Daten → Aus Text/CSV** öffnen                                    | Spalten korrekt getrennt, Umlaute richtig                                                              | ☐    |

---

## K. Spielwiese

| Nr.  | Schritte                     | Erwartetes Ergebnis                                  | Erg. |
| ---- | ---------------------------- | ---------------------------------------------------- | ---- |
| K-01 | **Spielwiese** öffnen        | je Typ der erste gespeicherte Chart, alle acht Typen | ☐    |
| K-02 | Eigener Schalter Dunkelmodus | alle Charts dunkel, gut lesbar                       | ☐    |
| K-03 | Eigener Schalter Sprache     | Beschriftungen und Zahlenformate wechseln            | ☐    |
| K-04 | Bearbeitungsversuch          | nichts lässt sich bearbeiten                         | ☐    |

---

## L. Zusammenspiel mit dem Backend

Vor diesem Abschnitt den Server neu starten ([1.4](#14-auslieferungszustand-wiederherstellen)).

| Nr.  | Schritte                                                                                                                                   | Erwartetes Ergebnis                                                                                                         | Erg. |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ---- |
| L-01 | Chart „Persistenz-Test“ speichern, Seite neu laden                                                                                         | Chart existiert weiter                                                                                                      | ☐    |
| L-02 | Zweiten Browser (oder privates Fenster) auf dieselbe Adresse                                                                               | sieht „Persistenz-Test“ (gemeinsame Datenbank)                                                                              | ☐    |
| L-03 | Server neu starten, Seite neu laden                                                                                                        | „Persistenz-Test“ ist weg (H2 im Arbeitsspeicher)                                                                           | ☐    |
| L-04 | Dashboard öffnen, Seite innerhalb von 5 Minuten neu laden; Antwort von `chart/data` ansehen                                                | zweites Laden: `is_cached: true` (Ergebnis-Cache), `queried_dttm` vom ersten Laden                                          | ☐    |
| L-05 | **Jetzt aktualisieren**                                                                                                                    | `force: true` in der Anfrage, Antwort `is_cached: false`                                                                    | ☐    |
| L-06 | Zeitstempel `changed_on` nach dem Speichern eines Charts (Netzwerk)                                                                        | `2026-06-30T00:00:00.000Z` (feste Uhr des Demo-Servers)                                                                     | ☐    |
| L-07 | Relative Zeitbereiche („Letzte Woche“) im Builder                                                                                          | Ergebnisse vorhanden; Grenzen wie in den Referenzdaten (Server rechnet mit „heute“ = 30.06.2026)                            | ☐    |
| L-08 | Netzwerk: eine Anfrage `chart/data` mit Status ≠ 2xx provozieren (D-370)                                                                   | Fehlerkörper `{"message": …, "errors": [{"error_type": …}]}`                                                                | ☐    |
| L-09 | Netzwerk: `GET /api/v1/chart/abc` direkt im Browser aufrufen                                                                               | 404 `{"message":"Chart not found"}`                                                                                         | ☐    |
| L-10 | Datasets lassen sich nicht ändern                                                                                                          | Oberfläche bietet keine Bearbeitung von Datasets an                                                                         | ☐    |
| L-11 | Server-Fenster während der Tests beobachten                                                                                                | keine `ERROR`-Einträge außer bei bewusst provozierten Fehlern                                                               | ☐    |
| L-12 | Server stoppen, im Dashboard **Jetzt aktualisieren**                                                                                       | Kacheln zeigen Fehlerkarten mit **Erneut versuchen**; nach Neustart des Servers funktioniert es wieder                      | ☐    |
| L-13 | Netzwerk: Chart überschreiben, Request- und Antwortkörper von `PUT /chart/<id>` ansehen                                                    | Request enthält `"version": n`, Antwort `"version": n + 1`                                                                  | ☐    |
| L-14 | „Leeres Dashboard“ in zwei Tabs im Bearbeitungsmodus; Tab 1 Textblock hinzufügen, **Speichern**; Tab 2 Textblock hinzufügen, **Speichern** | Tab 2: „Speichern fehlgeschlagen: Jemand anderes hat inzwischen gespeichert …“ (409); Bearbeitungsmodus und Entwurf bleiben | ☐    |
| L-15 | Ein Tab: Filterdialog öffnen, Filter speichern; danach **Bearbeiten**, Titel ändern, **Speichern**                                         | beide Speichervorgänge gelingen (kein 409, die Version aus dem Filter-Speichern wird übernommen)                            | ☐    |

---

## M. Querschnitt: Sprache, Dunkelmodus, Tastatur, Bildschirmgrößen

| Nr.  | Schritte                                                                               | Erwartetes Ergebnis                                                                        | Erg. |
| ---- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---- |
| M-01 | Alle Hauptseiten in EN durchklicken (Listen, Builder, Dashboard, Dialoge)              | keine deutschen Reste, keine rohen Schlüssel                                               | ☐    |
| M-02 | Zahlen in DE und EN vergleichen (Total revenue)                                        | DE `4.603.919,88 €`, EN `€4,603,919.88`; kompakt DE `4,6 Mio.`, EN `4.6M`                  | ☐    |
| M-03 | Alle Hauptseiten und Dialoge im Dunkelmodus                                            | ausreichender Kontrast, keine weißen Flächen, Chart-Achsen lesbar                          | ☐    |
| M-04 | Ganze App nur mit Tastatur: Navigation, Listen, Builder, Dashboard bearbeiten, Dialoge | alles erreichbar, sichtbarer Fokus, Escape schließt Dialoge und Menüs                      | ☐    |
| M-05 | Bildschirmleser (z. B. NVDA) auf einem Chart                                           | Chart hat eine Beschriftung (`aria-label`); „Daten anzeigen“ liefert die Werte als Tabelle | ☐    |
| M-06 | Fensterbreiten 1920, 1280, 1024, 768, 400 px                                           | keine horizontalen Scrollbalken der Seite, Inhalte bleiben bedienbar                       | ☐    |
| M-07 | Browser-Zoom 200 %                                                                     | App bleibt bedienbar                                                                       | ☐    |
| M-08 | Mobilgerät oder Geräteemulation (F12) im Dashboard                                     | Filterleiste anfangs eingeklappt, Kacheln untereinander                                    | ☐    |

---

## N. Gegenprobe mit dem Mock-Backend (optional)

Beide Backends sollen dieselben Zahlen liefern. Demo-App ohne Server starten (`pnpm dev` im
Projektordner, Abzeichen „Mock-API“ sichtbar) und vergleichen.

| Nr.  | Schritte                                                               | Erwartetes Ergebnis                                                                        | Erg. |
| ---- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---- |
| N-01 | Sales Overview in beiden Modi                                          | identische Zahlen in allen Charts                                                          | ☐    |
| N-02 | Big Number „Total Revenue“                                             | 247.055,61 €, +11,7 % in beiden Modi                                                       | ☐    |
| N-03 | Builder: Tabelle Dimension `country`, Count, Filter `channel` ist leer | gleiche Länder und Anzahlen; Reihenfolge bei gleichen Werten darf abweichen (dokumentiert) | ☐    |
| N-04 | Reiter Query                                                           | Mock: Pseudo-SQL; Server: echtes SQL mit `qd_c0`-Aliasen                                   | ☐    |

---

## Z. Abschluss

### Ergebnisübersicht

| Abschnitt               | Testfälle |  ✅ |  ❌ |  ⚠️ |  ⏭️ |
| ----------------------- | --------: | --: | --: | --: | --: |
| U Umgebung              |         5 |     |     |     |     |
| A Rahmen                |         8 |     |     |     |     |
| B Datasets              |        22 |     |     |     |     |
| C Chart-Liste           |        14 |     |     |     |     |
| D Chart-Builder         |       246 |     |     |     |     |
| E Dashboard-Liste       |        14 |     |     |     |     |
| F Dashboard ansehen     |        18 |     |     |     |     |
| G Dashboard bearbeiten  |        34 |     |     |     |     |
| H Native Filter         |        32 |     |     |     |     |
| I Auto-Refresh          |         9 |     |     |     |     |
| J CSV-Export            |        10 |     |     |     |     |
| K Spielwiese            |         4 |     |     |     |     |
| L Backend               |        15 |     |     |     |     |
| M Querschnitt           |         8 |     |     |     |     |
| N Gegenprobe (optional) |         4 |     |     |     |     |
| **Summe**               |   **443** |     |     |     |     |

### Fehlerbericht (Vorlage)

```markdown
### Fehler <laufende Nummer>: <kurzer Titel>

- **Testfall:** D-165
- **Schritte:** …
- **Erwartet:** …
- **Tatsächlich:** …
- **Häufigkeit:** immer / manchmal / einmal
- **Netzwerk / Konsole:** Statuscode, Fehlermeldung, ggf. Antwortkörper
- **Server-Log:** relevante Zeilen aus Fenster 1
- **Umgebung:** Browser + Version, Fensterbreite, Sprache, Dunkelmodus ja/nein, Commit
- **Screenshot:** Datei
```

### Freigabe

| Kriterium                                                           | Erfüllt |
| ------------------------------------------------------------------- | ------- |
| Alle Testfälle in A bis M ausgeführt (✅, ❌, ⚠️ oder begründet ⏭️) | ☐       |
| Kein offener Fehler der Schwere „blockierend“ oder „hoch“           | ☐       |
| Alle ⚠️ bewertet und als Fehler oder „hinnehmbar“ eingestuft        | ☐       |
| Referenzzahlen aus [2.](#2-referenzdaten) bestätigt                 | ☐       |

Getestet von: ____________________ Datum: ____________ Commit: ____________
