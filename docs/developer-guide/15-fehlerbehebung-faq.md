# 15. Fehlerbehebung und FAQ

## Fehlerbehebung

| Symptom                                                         | Ursache                                                                            | Lösung                                                                                                                            |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `[@jentsch/quasar-dashboard] vue-i18n is required …` beim Start | vue-i18n nicht vor dem Plugin installiert                                          | Boot-Reihenfolge `['i18n', 'dashboard']`, `legacy: false`; oder Option `locale`                                                   |
| `API not available – install the plugin …`                      | Store/Composable außerhalb der App oder vor `app.use(…)`                           | Plugin in einer Boot-Datei installieren; Stores erst danach verwenden                                                             |
| Texte erscheinen als Schlüssel (`qd.explore.run`)               | Host-i18n ist nicht die vom Plugin gefundene Instanz (mehrere vue-i18n-Versionen?) | eine vue-i18n-Version im Bundle sicherstellen; `pnpm why vue-i18n`                                                                |
| Keine Styles, Charts ohne Höhe                                  | `style.css` nicht importiert                                                       | `import '@jentsch/quasar-dashboard/style.css'`                                                                                    |
| Chart-Builder wächst endlos / Splitter fehlen                   | Builder ohne feste Höhe                                                            | Flex-Container mit Höhe (siehe [Schnellstart](01-schnellstart.md#charts-und-chart-builder))                                       |
| Dialoge/Benachrichtigungen fehlen                               | Quasar-Plugins nicht aktiv                                                         | `framework.plugins: ['Notify', 'Dialog', 'Loading', 'Dark']`                                                                      |
| Alle Requests scheitern mit „Netzwerkfehler“                    | falsche `baseUrl`, CORS, Server nicht erreichbar                                   | Netzwerk-Tab prüfen; CORS-Header am Backend                                                                                       |
| Demo-App gegen das Spring-Boot-Backend: alle Requests 403       | Direkter Aufruf, Frontend-Port (z. B. 9001) nicht in `allowed-origins`             | Dev-Proxy nutzen: `QD_API_PROXY` statt `VITE_API_BASE_URL` ([3.6](03-konfiguration.md#36-umgebungsvariablen-muster-der-demo-app)) |
| Demo-App zeigt trotz Backend Mock-Daten                         | `VITE_MOCK_API` nicht `false`                                                      | Variable setzen, Dev-Server neu starten                                                                                           |
| Requests ohne Cookies                                           | `credentials: 'omit'`                                                              | eigenes `fetch` mit `credentials: 'include'` ([Konfiguration](03-konfiguration.md#32-authentifizierung))                          |
| „Zeitraum“-Vorschau passt nicht zu den Daten                    | Client-Uhr ≠ Backend-„Jetzt“                                                       | Option `now` setzen                                                                                                               |
| Dashboard-Charts bleiben auf „Wird geladen“                     | Chart außerhalb des sichtbaren Bereichs (Lazy Loading)                             | hinscrollen – das ist gewollt; in Tests `refreshAll({ includeHidden: true })`                                                     |
| Nach Routenwechsel veraltete Dashboard-Daten                    | gleicher Store für gleiches Dashboard                                              | `:key="idOrSlug"` an `QdDashboard`; `load()` setzt den Store zurück                                                               |
| Legende fehlt nach Typwechsel (ältere Versionen)                | Einstellung der Tabelle übernommen                                                 | aktualisieren; behoben in „Unreleased“                                                                                            |
| Mock-Daten „verschwinden“ zwischen Tabs                         | jede Seite hat ihre In-Memory-DB; Persistenz erst beim Neuladen                    | Seite neu laden; `?mswReset` stellt den Seed her                                                                                  |
| MSW startet nicht unter `http://<IP>`                           | kein sicherer Kontext für Service Worker                                           | `localhost`/`127.0.0.1` nutzen; MSW fällt sonst auf In-Page-Interception zurück                                                   |
| E2E-Tests schlagen lokal mit falschen Daten fehl                | Playwright verwendet einen laufenden Mock-Server wieder                            | Tests nutzen Port 9010; `QD_E2E_PORT` nicht auf den Dev-Port setzen                                                               |
| Screenshot-Tests schlagen auf anderem OS fehl                   | Baselines sind plattformabhängig                                                   | Baselines auf der Zielplattform neu erzeugen                                                                                      |
| ECharts-Konsole: „Can't get DOM width or height“                | Container hatte beim Initialisieren Größe 0 (z. B. versteckter Tab)                | unkritisch, `autoresize` korrigiert; Container mit Größe versehen                                                                 |

## FAQ

**Gibt es ein fertiges Backend?**
Ja, eine Spring-Boot-Bibliothek in `backend/` (Java 21, PostgreSQL oder H2). Sie setzt den kompletten
REST-Vertrag um und liefert dieselben Ergebnisse wie das Mock-Backend. Siehe
[Backend-Handbuch](../backend-handbuch/README.md). Für andere Sprachen ist das Mock-Backend die
Spezifikation ([Kapitel 11](11-backend-anbindung.md)).

**Kann ich die Bibliothek ohne Quasar verwenden?**
Nein. Komponenten, Dialoge, Benachrichtigungen und das Theming basieren auf Quasar 2.

**Funktioniert die Bibliothek mit Vue Router im Hash-Modus?**
Ja. Sie nutzt nur `$router.beforeEach`, `currentRoute` und `replace` – unabhängig vom Modus.

**Kann ich mehrere Dashboards gleichzeitig anzeigen?**
Ja, jede Instanz hat ihren eigenen Store. Nur zwei Instanzen **desselben** Dashboards teilen sich den
Zustand.

**Kann ich einzelne Charts in eigene Seiten einbetten?**
Ja, mit `QdChartRenderer :chart-id`. Filter übergibst du per `:extra`
([Renderer](04-komponenten/chart-renderer-und-liste.md)).

**Wie beschränke ich Bearbeitungsrechte?**
Die Bibliothek kennt keine Rollen. Steuere es über Props und Routen:

- `QdDashboard :editable="false"` für reine Leser.
- Builder- und Listen-Routen für Leser nicht anbieten.
- Wichtig: Das Backend muss Schreibzugriffe selbst prüfen.

**Wie füge ich eigene Aktionen in Menüs ein?**
Über Slots (ADR-024): `QdDashboard` (`header-actions`, `menu`, `item-menu`), `QdChartList`
(`row-actions`), `QdDashboardList` (`actions`) und `QdChartBuilder` (`header-actions`). Eigene
Einträge erscheinen nach den eingebauten Aktionen; in Menüs als `<q-item clickable>`.

**Werden SQL-Ausdrücke vom Client gesendet?**
Nein. Ad-hoc-Metriken sind ausschließlich `SIMPLE` (Spalte + Aggregat). Gespeicherte Metriken werden
per Name referenziert; ihr Ausdruck wird nur angezeigt und vom Backend ausgewertet.

**Wie groß ist die Bibliothek?**
`dist/index.js` ca. 161 kB gzip ohne Peers. Davon entfallen große Teile auf interact.js
(grid-layout-plus) und markdown-it. Viz-Komponenten sind eigene, kleine Chunks.

**Welche Browser werden unterstützt?**
Aktuelle Chromium-, Firefox- und WebKit-Versionen. Die E2E-Suite läuft optional in allen dreien
(`QD_E2E_ALL_BROWSERS=true`).

**Kann ich das Erscheinungsbild der Charts anpassen?**
Ja:

- Pro Chart über die Anpassen-Controls.
- Global über Quasar-Farben, die CSS-Variablen `--qd-*` und eigene Paletten
  ([Theming](10-theming-a11y-i18n.md)).
- Tiefgreifend mit einem eigenen Plugin für den Typ ([Visualisierungen](08-visualisierungen/README.md)).

**Wie migriere ich gespeicherte Charts bei Parameteränderungen?**
Beim Öffnen im Builder werden fehlende Parameter mit den Standardwerten des Plugins ergänzt
(`init()`). Für umbenannte Parameter sollte das Backend gespeicherte `params` migrieren.
