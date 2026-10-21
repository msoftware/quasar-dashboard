# 8. Schritt-für-Schritt-Anleitungen

Die vier Anleitungen bauen aufeinander auf. Am Ende haben Sie drei eigene Charts und ein eigenes
Dashboard „Mein Vertrieb“ mit Filter. Planen Sie etwa 15 Minuten ein.

> **Ausgangslage:** Auslieferungszustand der Demo. Falls Sie schon experimentiert haben, setzen Sie die
> Daten auf der Startseite mit **„Mock-Daten zurücksetzen“** zurück bzw. starten den Demo-Server neu
> ([Erste Schritte](01-erste-schritte.md#auslieferungszustand-wiederherstellen)). Mit Demo-Server
> erhalten Sie dieselben Zahlen.
>
> Die Abläufe werden automatisch geprüft (`pnpm --filter demo docs:screenshots`). Zahlen und Bilder
> entsprechen genau dem, was Sie sehen werden.

---

## Anleitung 1: Umsatz je Region als Balkendiagramm

**Ziel:** Welche Region bringt den meisten Umsatz?

1. In der Navigation **Chart-Builder** öffnen.
2. Oben links bei **Dataset wählen** das Dataset **sales** auswählen.
3. In der Galerie auf **Balkendiagramm** klicken.
4. Im Reiter **Daten**, Abschnitt **Abfrage**, bei **X-Achse** die Spalte **region** wählen.
5. Bei **Metriken** auf **+ Metrik hinzufügen** klicken, den Reiter **Gespeichert** öffnen,
   **Total revenue** wählen und **Speichern**.
   _Schneller:_ **Total revenue** aus der linken Liste **Metriken** auf das Feld ziehen.
6. Bei **Sortierung** den Eintrag **total_revenue** wählen. Der Pfeil nach unten (absteigend) ist
   bereits aktiv.
7. **Chart aktualisieren** klicken (oder **Strg+Enter**).

   Sie sehen vier Balken, absteigend sortiert: EMEA (1.528.442,50 €), AMER, APAC, LATAM.

8. Reiter **Anpassen** öffnen und **Werte anzeigen** einschalten. Die Beträge erscheinen über den
   Balken – sofort, ohne neue Abfrage.

   ![Ergebnis von Anleitung 1](bilder/anleitung1-balken.png)

9. Oben rechts **Speichern** klicken:
   - **Chart-Name:** `Umsatz je Region`
   - **Zu Dashboard hinzufügen:** **Neues Dashboard**, Titel `Mein Vertrieb`
   - **Speichern**

   ![Speichern mit neuem Dashboard](bilder/anleitung1-speichern.png)

**Ergebnis:** Der Chart ist gespeichert, und das Dashboard „Mein Vertrieb“ ist angelegt (als Entwurf)
und enthält den Chart.

---

## Anleitung 2: Monatsumsatz im Vergleich zum Vorjahresmonat

**Ziel:** Eine Kennzahl „Umsatz im letzten Monat“ mit der Veränderung gegenüber demselben Monat im
Vorjahr.

1. In der Navigation erneut **Chart-Builder** öffnen. Es beginnt ein neuer, leerer Chart.
2. Dataset **sales** wählen, in der Galerie **Big Number** anklicken.
3. Zum Reiter **Daten** wechseln. (Der Builder merkt sich den zuletzt geöffneten Reiter – nach
   Anleitung 1 ist noch **Anpassen** offen.)
4. **Metrik:** über **+ Metrik hinzufügen** → **Gespeichert** → **Total revenue**.
5. Abschnitt **Zeit**, **Time Grain:** **Monat** (vorbelegt ist Tag).
6. **Vergleichsperioden:** `12` – bei Monaten bedeutet das „gleicher Monat im Vorjahr“.
7. **Chart aktualisieren.**

   ![Ergebnis von Anleitung 2](bilder/anleitung2-big-number.png)

   Die große Zahl ist der Umsatz im Juni 2026 (247.055,61 €). Darunter: **+37,2 % ggü. 12 Perioden
   davor**, also gegenüber Juni 2025. Die Linie zeigt den Verlauf aller Monate. Im Reiter **Ergebnis**
   sehen Sie die Monatswerte als Tabelle.

8. **Speichern:** Name `Umsatz ggü. Vorjahresmonat`, **Zu Dashboard hinzufügen** →
   **Bestehendes Dashboard** → **Mein Vertrieb** → **Speichern**.

> **Warum Juni 2026?** Die Demo-Daten enden am 29.06.2026, „heute“ ist der 30.06.2026. Juni 2026 ist
> damit (fast) vollständig. Wäre der letzte Monat erst halb vorbei, sollten Sie den
> [Zeitbereich](03-chart-builder.md#den-zeitbereich-wählen) auf ganze Monate begrenzen, sonst fällt der
> Vergleich zu niedrig aus.

---

## Anleitung 3: Gehälter nach Abteilung und Stufe

**Ziel:** Ein Überblick, wo die höchsten Durchschnittsgehälter liegen – mit einem anderen Dataset.

1. **Chart-Builder** öffnen, Dataset **employees**, Typ **Heatmap**, Reiter **Daten**.
2. **X-Achse:** `department`, **Y-Achse:** `level`.
3. **Metrik:** gespeicherte Metrik **Avg. salary**.
4. **Chart aktualisieren.**
5. Reiter **Anpassen** → **Werte anzeigen** einschalten.

   ![Ergebnis von Anleitung 3](bilder/anleitung3-heatmap.png)

   Je dunkler, desto höher das Durchschnittsgehalt. Am höchsten: Lead in Engineering (109.948 €), am
   niedrigsten: Junior im Support (31.653 €). Die Farbskala unten zeigt den Wertebereich.

6. **Speichern:** Name `Gehalt Abteilung × Stufe`, **Nicht hinzufügen** (kein Dashboard).

> **Hinweis:** Ist die Kachel schmal, blendet die X-Achse jede zweite Beschriftung aus. Fahren Sie mit
> der Maus über eine Zelle, um Abteilung, Stufe und Wert zu sehen, oder machen Sie den Chart breiter.
>
> **Weiter ausprobieren:** **Normalisierung** auf **Zeile (x)** stellen. Dann vergleicht jede Spalte
> nur die Stufen innerhalb einer Abteilung – die Rangfolge Lead > Senior > Mid > Junior wird in jeder
> Abteilung sichtbar.

---

## Anleitung 4: Das Dashboard ausbauen

**Ziel:** „Mein Vertrieb“ bekommt einen Regionsfilter, einen Textblock, einen weiteren Chart und ein
übersichtliches Layout.

### Öffnen und Filter anlegen

1. Navigation **Dashboards** → auf **Mein Vertrieb** klicken. Es enthält die Charts aus Anleitung 1
   und 2 untereinander.
2. **Bearbeiten** klicken.
3. **Filter verwalten** → **+ Filter hinzufügen**:
   - **Name:** `Region`
   - **Filtertyp** (Wert) und **Dataset** (sales) sind bereits passend vorbelegt.
   - **Spalte:** `region`
   - **Mehrfachauswahl** ist eingeschaltet.

   ![Neuer Filter Region](bilder/anleitung4-filter.png)

4. **Speichern** im Filter-Dialog. Der Filter ist damit bereits dauerhaft gespeichert.

> Legen Sie Filter am besten **vor** den Änderungen am Layout an. Speichern Sie Filter, während das
> Layout ungespeicherte Änderungen hat, fragt die App fälschlich „Ungespeicherte Änderungen – Trotzdem
> verlassen?“. Wählen Sie dann **Bleiben**; es geht nichts verloren
> ([FAQ](09-tipps-und-faq.md#beim-speichern-eines-filters-erscheint-ungespeicherte-änderungen)).

### Textblock und Chart hinzufügen

5. Im Panel **Elemente** rechts den Reiter **Layout-Elemente** öffnen und auf **Markdown-Text** klicken.
   Unten im Raster erscheint ein Textblock.
6. Im Textblock auf das Stift-Symbol klicken und den Text ersetzen:

   ```markdown
   ## Mein Vertrieb

   Umsatz nach Region und Produktlinie. **Filter links** wählen.
   ```

   **Übernehmen** klicken.

7. Reiter **Charts** öffnen und auf **Revenue Share by Product Line** klicken. Der Donut erscheint
   unten im Raster.

   ![Alle Elemente untereinander](bilder/anleitung4-bearbeiten.png)

### Anordnen

8. Ordnen Sie die Elemente in zwei Spalten an. Mit der Maus: am Griff ⠿ links oben in einer Kachel
   ziehen; Größe über die Ecke unten rechts. Oder mit der Tastatur – Kachel mit der **Tab**-Taste
   fokussieren, dann:
   - **Umsatz ggü. Vorjahresmonat:** 6 × **→**
   - **Textblock:** 1 × **Umschalt+←** (schmaler), dann 9 × **→**
   - **Revenue Share by Product Line:** 6 × **→**

   Die Kacheln rücken automatisch nach oben, sobald dort Platz ist.

   ![Angeordnetes Dashboard im Bearbeitungsmodus](bilder/anleitung4-angeordnet.png)

9. **Speichern** in der Werkzeugleiste.

### Filtern

10. In der Filterleiste bei **Region** den Wert **EMEA** wählen und **Filter anwenden** klicken.

    ![Fertiges Dashboard, gefiltert auf EMEA](bilder/anleitung4-dashboard.png)

    Alle drei Charts zeigen jetzt nur EMEA (Trichter-Symbol mit „1“). Der Balken zeigt nur noch EMEA,
    die Big Number den EMEA-Umsatz im Juni 2026, der Donut die Produktlinien in EMEA.

**Optional – veröffentlichen:** In der Dashboard-Liste auf die Weltkugel der Karte klicken, oder im
Bearbeitungsmodus **Eigenschaften** → **Veröffentlicht**.

---

## Ideen zum Weiterüben

| Aufgabe                                           | Hinweise                                                                                                                |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Die 10 Länder mit dem höchsten Umsatz als Tabelle | `sales`, Tabelle, Dimension `country`, Metrik Total revenue, Sortierung total_revenue absteigend, Zeilenlimit **10**    |
| Umsatzentwicklung je Kanal als gestapelte Fläche  | `sales`, Linie, X-Achse `order_date`, Time Grain Monat, Serie `channel`; Anpassen: Fläche füllen, Stapeln **Gestapelt** |
| Tagesrhythmus der Besuche                         | `web_traffic`, Linie, X-Achse `ts`, Time Grain **Stunde**, Zeitbereich Letzte Woche, Serie `device`                     |
| Lagerbestand je Lager und Produktlinie            | `inventory`, Pivot-Tabelle, Zeilen `warehouse`, Spalten `product_line`, Metrik Total stock, Heatmap-Färbung an          |
| Retouren ausschließen                             | In Anleitung 1 einen Filter `is_returned` **ist falsch** ergänzen und vergleichen                                       |
| Dashboard „Personal“                              | Neues Dashboard; Charts aus `employees`; nativer Filter **Wert** auf `department`                                       |
