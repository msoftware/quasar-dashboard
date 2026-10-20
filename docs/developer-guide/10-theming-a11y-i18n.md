# 10. Theming, Barrierefreiheit und i18n

## 10.1 Theming

### Grundsätze

- Alle Stile sind mit `.qd-` präfixiert. Es gibt keine globalen Tag-Selektoren, damit die Bibliothek die
  App nicht verändert.
- Farben kommen aus den **Quasar-CSS-Variablen** (`--q-primary`, `--q-secondary`, `--q-negative` …).
  Das Branding der App greift also automatisch.
- Dark Mode folgt `$q.dark` (`body.body--dark`). ECharts nutzt dann sein `dark`-Theme; Achsen,
  Tabellen und Karten wechseln ihre Farben.

### CSS-Variablen der Bibliothek

Definiert auf `:root` in `src/styles/index.scss`. Du kannst sie in der App überschreiben:

| Variable                           | Standard (hell)                             | Standard (dunkel) | Verwendung                                 |
| ---------------------------------- | ------------------------------------------- | ----------------- | ------------------------------------------ |
| `--qd-surface`                     | `#ffffff`                                   | –                 | Hintergrund von Kacheln und Tabellenköpfen |
| `--qd-surface-dark`                | `#1d1d1d`                                   | –                 | Tabellenköpfe im Dark Mode                 |
| `--qd-border` / `--qd-border-dark` | `rgba(0,0,0,.12)` / `rgba(255,255,255,.16)` | –                 | Rahmen                                     |
| `--qd-muted-opacity`               | `0.75`                                      | –                 | sekundäre Texte (`.qd-muted`)              |
| `--qd-flag-groupby`                | `#1565c0`                                   | `#90caf9`         | Flag „gruppierbar“                         |
| `--qd-flag-filterable`             | `#00695c`                                   | `#80cbc4`         | Flag „filterbar“                           |
| `--qd-flag-temporal`               | `#512da8`                                   | `#b39ddb`         | Flag „zeitlich“                            |

```scss
// App: Kacheln leicht abgesetzt
:root {
  --qd-surface: #fafafa;
}
```

### Farbpaletten der Charts

| ID                                                      | Art         | Verwendung                                    |
| ------------------------------------------------------- | ----------- | --------------------------------------------- |
| `qdDefault`, `qdPastel`, `qdVivid`, `qdEarth`, `qdMono` | kategorial  | Serien, Tortenstücke (`color_scheme`)         |
| `blues`, `greens`, `reds`, `viridis`, `oranges`         | sequenziell | Heatmap, Pivot-Zellen (`linear_color_scheme`) |

Definiert in `src/utils/colors.ts`. Neue Paletten erfordern dort einen Eintrag und Texte unter
`qd.explore.colorSchemes.<id>`.

### Kontrast (WCAG AA) – Empfehlung für die App

Quasar nutzt **eine** Markenpalette für hellen und dunklen Modus. Keine einzelne Primärfarbe erreicht
4,5:1 sowohl als Text auf `#121212` als auch als Hintergrund hinter weißer Schrift. Die App sollte
deshalb setzen:

```scss
// src/css/quasar.variables.scss
$primary: #1565c0; // Material Blue 800 – weiße Schrift 5,8:1
$positive: #2e7d32; // Material Green 800 – Erfolgsmeldungen 5,1:1
```

```scss
// src/css/app.scss
body.body--dark {
  --q-primary: #90caf9;
  --q-negative: #ef9a9a;

  // helle Primärfarbe würde weiße Kopfzeilenschrift auf hellem Grund erzeugen
  .q-header {
    background: $dark;
    color: #fff;
  }
  .bg-primary.text-white,
  .bg-negative.text-white {
    color: rgba(0, 0, 0, 0.87) !important;
  }
}
```

Die Demo-App nutzt genau diese Einstellungen. Der E2E-Test E-20 prüft alle Hauptseiten in beiden
Modi mit axe.

## 10.2 Barrierefreiheit

| Bereich  | Umsetzung                                                                                                                                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tastatur | Alle Controls sind erreichbar. Metrik-Chips: Enter bearbeiten, Alt+←/→ verschieben. Raster im Bearbeitungsmodus: Pfeile verschieben, Shift+Pfeile ändern die Größe. Strg+Enter führt aus, Strg+Z/Y macht rückgängig/wiederholt. |
| Fokus    | sichtbarer Fokusring (`outline: 2px solid var(--q-primary)`) in Builder und Dashboard                                                                                                                                           |
| Charts   | `role="figure"` + `aria-label` am Renderer, `role="img"` + Label am Canvas, ECharts-ARIA aktiv; „Daten anzeigen“ als Tabellen-Alternative                                                                                       |
| Listen   | Listen mit klickbaren Einträgen nutzen `role="none"` bzw. `role="menu"` in Menüs (gültige ARIA-Struktur)                                                                                                                        |
| Chips    | Bearbeiten (Text-Button) und Entfernen (Icon) sind getrennte Bedienelemente, nicht verschachtelt                                                                                                                                |
| Zustände | `aria-busy` beim Laden, `role="status"` für Hinweise                                                                                                                                                                            |
| Dialoge  | Quasar-Fokusfalle; Bestätigungen mit eindeutigen Buttons                                                                                                                                                                        |
| Sprache  | Die Galerie setzt `lang` für korrekte Silbentrennung; die App sollte `document.documentElement.lang` setzen                                                                                                                     |

Beim Erweitern: Neue Bedienelemente bekommen ein `aria-label` (aus i18n), wenn sie keinen sichtbaren
Text haben. Verschachtle keine interaktiven Elemente. Prüfe neue Seiten mit dem axe-Test
(`apps/demo/e2e/a11y.spec.ts`).

## 10.3 Internationalisierung

### Wie die Texte in die App kommen

- Die Bibliothek liefert `de` und `en` unter dem Namensraum **`qd`**.
- Das Plugin fügt sie per `i18n.global.mergeLocaleMessage(locale, messages[locale])` in die
  vue-i18n-Instanz der App ein.
- Komponenten verwenden ausschließlich `useI18n()` mit Schlüsseln `qd.*`.
- Zahlen und Datumswerte werden per `Intl` mit der aktiven Locale formatiert.

```ts
// Sprache umschalten – Bibliothek folgt automatisch
i18n.global.locale.value = 'en'
```

Die Quasar-Sprachpakete (z. B. Paginierung, `QDate`-Monatsnamen) schaltet die App selbst:

```ts
import { Quasar } from 'quasar'
import quasarEn from 'quasar/lang/en-US'

Quasar.lang.set(quasarEn)
document.documentElement.lang = 'en'
```

### Texte überschreiben

Du überschreibst einzelne Texte, indem du **nach** der Installation des Plugins mergst:

```ts
i18n.global.mergeLocaleMessage('de', {
  qd: { dashboard: { edit: 'Anpassen' }, explore: { untitled: 'Neuer Bericht' } },
})
```

### Weitere Sprachen

Kopiere `src/i18n/en.ts` als Vorlage und füge die Übersetzung hinzu:

```ts
import { qdMessages } from '@jentsch/quasar-dashboard'

i18n.global.mergeLocaleMessage('fr', { qd: { ...frenchMessages } }) // gleiche Struktur wie qdMessages.en.qd
```

Für vollständige Typsicherheit innerhalb der Bibliothek wird eine neue Sprache in `src/i18n/` angelegt
(typisiert mit `MessageSchema`) und in `messages` sowie `QdLocale` aufgenommen.

### Eigene Texte ergänzen

- Plugins und Controls verwenden Schlüssel **unter `qd.`**: `labelKey: 'explore.viz.gauge.name'` wird
  zu `qd.explore.viz.gauge.name`.
- Konventionen:
  - Control-Labels: `qd.explore.controls.<name>`
  - Optionen: `qd.explore.options.<name>`
  - Viz-Typen: `qd.explore.viz.<type>.{name,description}`
  - Fehler: `qd.validation.<key>`
- In der Bibliothek definiert `en.ts` das Schema (`MessageSchema`); `de.ts` muss es erfüllen. Ein
  fehlender Schlüssel ist ein Compile-Fehler. Ein Unit-Test prüft zusätzlich die Gleichheit der
  Schlüssel.
- ESLint (`@intlify/vue-i18n/no-raw-text`) verbietet feste Texte in Templates der Bibliothek.

Aufbau des Namensraums: [Referenz › i18n-Schlüssel](referenz/i18n-schluessel.md).
