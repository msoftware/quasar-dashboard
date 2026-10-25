# 1. Erste Schritte

## Demo starten

Die Demo-App läuft lokal im Browser. Im Projektordner starten Sie sie mit:

```bash
pnpm install   # nur beim ersten Mal
pnpm dev
```

Danach ist die App unter <http://localhost:9000/> erreichbar. Andere Geräte im selben Netz (z. B.
ein Tablet) erreichen sie über die Netzwerkadresse, die beim Start angezeigt wird
(`App URL … http://192.168.…:9000/`).

> **Hinweis:** Die Demo braucht keinen Server mit echter Datenbank. Ein eingebautes **Mock-Backend**
> beantwortet alle Anfragen direkt im Browser mit erzeugten Beispieldaten. Das orangefarbene Abzeichen
> **„Mock-API“** in der Kopfzeile zeigt diesen Modus an.

### Mit dem Demo-Server starten

Die Demo kann statt des Mock-Backends auch einen echten Server mit Datenbank verwenden: das
mitgelieferte **Spring-Boot-Backend**. Es enthält dieselben Beispieldaten, Charts und Dashboards, und
„heute“ ist ebenfalls der 30.06.2026. Alle Anleitungen dieses Handbuchs funktionieren damit genauso.

Dafür brauchen Sie zusätzlich ein Java 21 (JDK) und zwei Fenster der Kommandozeile:

```bash
# Fenster 1: den Server starten (im Projektordner)
cd backend
./gradlew :quasar-dashboard-backend-demo:bootRun
```

```bash
# Fenster 2: die Demo-App mit dem Server verbinden
cd apps/demo
VITE_MOCK_API=false QD_API_PROXY=http://localhost:8080 pnpm quasar dev
```

Unter Windows in der PowerShell lautet die zweite Zeile im zweiten Fenster:

```powershell
$env:VITE_MOCK_API = "false"; $env:QD_API_PROXY = "http://localhost:8080"; pnpm quasar dev
```

Die App ist wieder unter <http://localhost:9000/> erreichbar. Das Abzeichen **„Mock-API“** fehlt
jetzt, und die Schaltfläche **„Mock-Daten zurücksetzen“** auf der Startseite ist ausgeblendet. Was
sich beim Speichern ändert, steht unter
[Wo werden meine Änderungen gespeichert?](#wo-werden-meine-änderungen-gespeichert). Einrichtung,
weitere Einstellungen und Problemlösungen für den Server beschreibt das
[Backend-Handbuch](../backend-handbuch/02-schnellstart.md).

## Die Oberfläche

![Startseite](bilder/start.png)

| Bereich                       | Funktion                                                                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Navigation (links)**        | Start, Datasets, Charts, Chart-Builder, Dashboards, Spielwiese. Auf schmalen Bildschirmen öffnet das ☰-Symbol die Navigation. |
| **Kopfzeile: DE / EN**        | Sprache der Oberfläche. Die Wahl wird im Browser gespeichert.                                                                  |
| **Kopfzeile: Mond/Sonne**     | Dunkelmodus ein- und ausschalten. Charts übernehmen das Farbschema.                                                            |
| **Kacheln der Startseite**    | Direkte Einstiege in die Bereiche.                                                                                             |
| **„Mock-Daten zurücksetzen“** | Stellt den Auslieferungszustand wieder her (nur im Mock-Modus, siehe unten).                                                   |

Die Bereiche im Überblick:

| Bereich                              | Wofür                                                                                   |
| ------------------------------------ | --------------------------------------------------------------------------------------- |
| [Datasets](02-datasets.md)           | Welche Daten gibt es? Spalten, Metriken und Rohdaten ansehen.                           |
| [Charts](05-charts-verwalten.md)     | Alle gespeicherten Charts suchen, öffnen, kopieren, löschen.                            |
| [Chart-Builder](03-chart-builder.md) | Einen Chart erstellen oder ändern.                                                      |
| [Dashboards](06-dashboards.md)       | Dashboards ansehen, filtern, bearbeiten und neu anlegen.                                |
| Spielwiese                           | Zeigt je Visualisierungstyp den ersten gespeicherten Chart – ideal für einen Überblick. |

![Spielwiese mit einem Beispiel je Visualisierungstyp](bilder/spielwiese.png)

## Wichtig zu wissen: das Datum „heute“

Die Beispieldaten enden am **30.06.2026**. Damit relative Zeitbereiche wie „Letzter Monat“ sinnvolle
Ergebnisse liefern, rechnet die Demo mit diesem Tag als **heute** – unabhängig vom tatsächlichen
Datum Ihres Rechners.

„Heute“ bedeutet dabei den 30.06.2026 um 0:00 Uhr. Das Ende eines Zeitbereichs ist immer
**ausschließlich**: Der Endzeitpunkt selbst gehört nicht mehr dazu. Daraus ergibt sich:

| Sie wählen             | Berücksichtigte Tage (jeweils einschließlich) |
| ---------------------- | --------------------------------------------- |
| Letzter Tag            | 29.06.2026                                    |
| Letzte Woche           | 23.06.2026 – 29.06.2026                       |
| Letzter Monat          | 30.05.2026 – 29.06.2026                       |
| Letztes Quartal        | 30.03.2026 – 29.06.2026                       |
| Letztes Jahr           | 30.06.2025 – 29.06.2026                       |
| `6 months ago : today` | 30.12.2025 – 29.06.2026                       |

Die Vorschau „Aufgelöstes Intervall“ im Zeitbereichs-Dialog zeigt die genauen Grenzen an, z. B.
`2025-12-30 ≤ t < 2026-06-30`.

## Wo werden meine Änderungen gespeichert?

Das hängt davon ab, wie die Demo gestartet wurde:

| Modus                                 | Gespeichert in          | Wer sieht die Änderungen?           | Wie lange?                                          |
| ------------------------------------- | ----------------------- | ----------------------------------- | --------------------------------------------------- |
| **Mock-Modus** (Abzeichen „Mock-API“) | Speicher Ihres Browsers | nur dieser Browser auf diesem Gerät | bis Sie zurücksetzen oder die Website-Daten löschen |
| **Mit Demo-Server**                   | Datenbank des Servers   | alle, die dieselbe Demo-App öffnen  | bis zum Neustart des Servers*                       |

\* Der Demo-Server hält seine Datenbank standardmäßig nur im Arbeitsspeicher. Nach einem Neustart
beginnt er wieder mit dem Auslieferungszustand. Mit einer PostgreSQL-Datenbank bleiben die Daten
dauerhaft erhalten ([Backend-Handbuch](../backend-handbuch/02-schnellstart.md#24-mit-postgresql)).

### Im Mock-Modus

Im Mock-Modus speichert die Demo neue und geänderte Charts und Dashboards im **Speicher Ihres
Browsers** (`localStorage`). Daraus folgt:

- Ihre Änderungen bleiben nach dem Neuladen der Seite und nach einem Neustart des Browsers erhalten.
- Ein anderer Browser oder ein anderes Gerät sieht den Auslieferungszustand, nicht Ihre Änderungen.
- Ein privates Fenster beginnt immer mit dem Auslieferungszustand.
- Die Daten der Datasets selbst (die Bestellungen, Besuche usw.) sind fest und können nicht verändert
  werden – nur Charts, Dashboards und Filter.

### Auslieferungszustand wiederherstellen

Sie haben Charts gelöscht oder ein Dashboard verändert und wollen von vorn beginnen?

- Auf der **Startseite** auf **„Mock-Daten zurücksetzen“** klicken. Die Seite lädt danach neu.
- Alternativ an eine beliebige Adresse `?mswReset=1` anhängen, z. B.
  `http://localhost:9000/?mswReset=1`.

> **Achtung:** Das Zurücksetzen entfernt **alle** eigenen Charts und Dashboards in diesem Browser
> unwiderruflich.

**Mit Demo-Server** gibt es die Schaltfläche nicht. Starten Sie stattdessen den Server neu (im
Server-Fenster **Strg+C**, dann den Startbefehl wiederholen) und laden Sie die Seite neu. Das
entfernt die eigenen Inhalte für **alle**, die mit diesem Server arbeiten.

## Sprache und Zahlenformate

Die Sprache bestimmt auch die Schreibweise von Zahlen:

| Sprache  | Zahl           | Währung          | große Zahl, kompakt |
| -------- | -------------- | ---------------- | ------------------- |
| Deutsch  | `1.234.567,89` | `1.234.567,89 €` | `1,2 Mio.`          |
| Englisch | `1,234,567.89` | `€1,234,567.89`  | `1.2M`              |

Datumsangaben erscheinen in beiden Sprachen standardmäßig als `2026-06-30` (mit Uhrzeit, wenn sie
nicht Mitternacht ist: `2026-06-29 14:05`). Im Chart-Builder können Sie ein anderes Datumsformat
wählen, z. B. `30.06.2026` (siehe [Formate](09-tipps-und-faq.md#datumsformate)).

Namen von Datasets, Spalten, Metriken und Charts stammen aus den Daten und werden nicht übersetzt.
Die mitgelieferten Beispiele sind deshalb englisch benannt („Total revenue“, „Sales Overview“).

## Dunkelmodus

![Dashboard im Dunkelmodus](bilder/dunkelmodus.png)

Das Mond-Symbol in der Kopfzeile schaltet um. Alle Charts, Tabellen und Dialoge passen sich an. Die
Demo-App merkt sich die Wahl wie die Sprache auch nach dem Neuladen.

## Bedienung mit der Tastatur

Alle Funktionen sind ohne Maus erreichbar (Tab-Taste, Pfeiltasten, Enter, Escape). Die wichtigsten
Tastenkürzel stehen in [Kapitel 9](09-tipps-und-faq.md#tastenkürzel).
