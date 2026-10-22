# 14. Erweitern und Mitwirken

## 14.1 Arbeitsablauf

```bash
pnpm install
pnpm dev                     # Demo mit Mock-API und HMR auf die Library-Quellen
pnpm lint && pnpm typecheck && pnpm format:check
pnpm test && pnpm test:e2e
pnpm build:lib && pnpm size-check
```

Die Demo bindet im Dev-Modus die **Quellen** der Bibliothek ein (Vite-Alias). Änderungen sind sofort
sichtbar. Mit `QD_API_PROXY=http://localhost:8080` (und `VITE_MOCK_API=false`) läuft sie gegen das
Spring-Boot-Backend statt gegen das Mock-Backend
([Backend-Anbindung](11-backend-anbindung.md#die-demo-app-gegen-das-spring-boot-backend)).

**CI:** `.github/workflows/ci.yml` führt bei jedem Push auf `main` und jedem Pull Request Lint,
Typecheck, Format, Unit- und Browser-Tests, den Abgleich der Backend-Fixtures mit dem Mock-Backend,
Build und Size-Check aus (auf Windows, weil die Screenshot-Referenzen dort entstehen) sowie den
Gradle-Build von Bibliothek, Demo und Beispielanwendung (Ubuntu, JDK 21). Die E2E-Tests laufen
nachts und auf Anforderung (`e2e.yml`). Pull Requests prüft zusätzlich `dependency-review.yml` auf
neue Abhängigkeiten mit bekannten Schwachstellen; Dependabot schlägt wöchentlich Updates vor.

Am Java-Backend arbeitest du in `backend/` mit Gradle. Einrichtung, Arbeitsablauf und Checklisten
stehen im [Backend-Handbuch, Kapitel 12](../backend-handbuch/12-am-backend-entwickeln.md). `pnpm build:demo:dist` baut die Demo gegen `dist` – damit prüfst du das veröffentlichte
Paket.

## 14.2 Konventionen

| Thema          | Regel                                                                                                                                                     |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript     | `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`; kein `any` (ESLint-Fehler), kein `@ts-ignore` ohne Begründung |
| Importe        | `import type` für Typen; Library importiert nie aus `apps/` oder `@jentsch/mock-backend` (Ausnahme `shared/time-range`)                                   |
| Kapselung      | `grid-layout-plus` nur in `DashboardGrid.vue`; ECharts-Module nur in `viz/echarts.ts`; `v-html` nur in `MarkdownView.vue`                                 |
| UI             | nur Quasar-Komponenten; Klassen mit Präfix `.qd-`; Farben über Quasar-Variablen; Dark Mode berücksichtigen                                                |
| Texte          | ausschließlich i18n (`qd.*`), DE **und** EN; ESLint `@intlify/vue-i18n/no-raw-text`                                                                       |
| Testbarkeit    | jedes Bedienelement mit `data-testid="qd-…"`; Uhr und Animationen injizierbar                                                                             |
| Formatierung   | Prettier: ohne Semikolon, einfache Anführungszeichen, Zeilenbreite 100                                                                                    |
| Commits        | Conventional Commits (`feat(viz): …`, `fix(dashboard): …`, `test(e2e): …`, `feat(backend): …`, `docs: …`)                                                 |
| Entscheidungen | Abweichungen von der Spezifikation als ADR in `docs/DECISIONS.md`                                                                                         |
| Änderungen     | Eintrag im `CHANGELOG.md` unter „Unreleased“                                                                                                              |

### Definition of Done für Änderungen

- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm format:check` grün
- [ ] Unit-Tests für Logik, Browser-Test mit Screenshot für neue UI, E2E für neue Abläufe
- [ ] Coverage-Schwellwerte eingehalten (`pnpm test:coverage`)
- [ ] DE- und EN-Texte vorhanden
- [ ] axe ohne `serious`/`critical`-Verstöße (`e2e/a11y.spec.ts`)
- [ ] `pnpm size-check` grün
- [ ] CHANGELOG und dieses Handbuch aktualisiert
- [ ] Bei Änderungen am REST-Vertrag: Orakel-Export und `./gradlew build` in `backend/` grün,
      [Backend-Handbuch](../backend-handbuch/README.md) aktualisiert
- [ ] CI-Lauf des Pull Requests grün

## 14.3 Rezepte

### Neue UI-Komponente in der Bibliothek

1. Datei im passenden Bereich (`components/dataset|explore|dashboard|filters|common`).
2. `<script setup lang="ts">`, `useI18n()` für alle Texte, Props/Events typisiert.
3. Wurzelelement mit `.qd-<name>` und `data-testid="qd-<name>"`, Bedienelemente mit eigenen Testids.
4. Zustände über `QdLoadingOverlay`/`QdListSkeleton`, `QdErrorCard`, `QdEmptyState`; Meldungen über
   `errorMessage(e, t)`.
5. Texte in `i18n/en.ts` (Schema) und `i18n/de.ts`.
6. Browser-Test mit `toMatchScreenshot` (hell, ggf. dunkel) und Interaktionen.
7. Soll sie öffentlich sein: Export in `src/index.ts`, ggf. globale Registrierung in `plugin.ts`,
   Dokumentation.

### Neuer Control-Typ

Beispiel: ein Farbwähler `color` für eine einzelne Farbe.

1. `src/types/viz.ts`: `'color'` zu `ControlType` hinzufügen.
2. `components/explore/controls/ControlRenderer.vue`: Zweig `v-else-if="control.type === 'color'"`
   mit Eingabe, `data-testid="qd-input-<name>"`, Fehleranzeige wie bei den anderen Typen.
3. Falls der Wert vom Dataset abhängt: `adaptParamsToDataset` (`viz/shared/params.ts`) erweitern.
4. Verwenden: `c('bar_color', 'color')` in einem `controlPanel`, Standardwert in `defaults()`.
5. Texte für den Control (`qd.explore.controls.bar_color`), Tests (Unit für Params, Browser für
   Renderer).

### Neuer Typ für native Filter

Beispiel: `filter_search` (Freitext mit `ILIKE`).

1. `types/domain.ts`: `NativeFilterType` erweitern.
2. `utils/native-filters.ts`:
   - `isEmptyFilterValue` – wann gilt der Wert als leer?
   - `toQueryFilters` – Umsetzung in `QueryFilter` (`{ col, op: 'ILIKE', val: `%${text}%` }`).
   - `buildChartFilterState` – den neuen Typ zu Werte-/Range-Filtern zählen (Spalte nötig).
3. `components/filters/NativeFilterControl.vue`: Eingabe für den Typ.
4. `components/filters/FilterConfigDialog.vue`: Typ in `TYPES`/`typeOptions`; Spaltenfilter, falls
   nur bestimmte Spalten passen.
5. Texte `qd.filters.types.filter_search` (DE/EN).
6. Tests: `test/unit/native-filters.test.ts` (Wirkung, Scope, Pflicht), Browser-Test der Filterleiste,
   E2E-Ablauf.

### Neue Farbpalette

1. `utils/colors.ts`: Eintrag in `COLOR_SCHEMES` (kategorial) oder `SEQUENTIAL_SCHEMES`.
2. `types/viz.ts`: ID zu `ColorSchemeId` bzw. `SequentialSchemeId`.
3. Text `qd.explore.colorSchemes.<id>`.
4. Auf Kontrast achten (Linien und Flächen auf hellem und dunklem Hintergrund).

### Neuer API-Endpunkt

1. Typen in `types/api.ts` bzw. `types/domain.ts`.
2. Methode im passenden Modul `api/endpoints/*.ts` (Signal für Lesezugriffe durchreichen).
3. Mock-Handler in `mock-backend/src/handlers/*.ts` (Validierung, Fehlercodes) + Test in
   `mock-backend/test/handlers.test.ts`.
4. Store-Aktion, falls UI-Zustand betroffen ist (pessimistisch, Fehler in `error` und werfen).
5. [REST-Referenz](referenz/rest-api.md) ergänzen – ein echtes Backend muss nachziehen.
6. Spring-Boot-Backend nachziehen: Controller, Service und API-Test in `backend/`
   ([Backend-Handbuch, 12.11](../backend-handbuch/12-am-backend-entwickeln.md#1211-checklisten-für-typische-änderungen)).

### Neuer Dashboard-Item-Typ

Beispiel: ein Bild-Element.

1. `types/domain.ts`: Variante in `DashboardItem` (`{ id; type: 'image'; url: string }`).
2. `utils/grid.ts`: `normalizePosition` akzeptiert den Typ; Standardgröße in `DEFAULT_ITEM_SIZES`.
3. `stores/dashboard-view.ts`: `addImage(url, at?)` analog zu `addMarkdown` (über `mutate()` für
   Undo).
4. `components/dashboard/`: Item-Komponente (Kopf mit `qd-drag-handle`, Entfernen im Edit-Modus) und
   Rendering im `item`-Slot von `DashboardGrid` in `QdDashboard.vue`.
5. `ElementsPanel.vue`: Eintrag im Tab „Layout-Elemente“ (Klick + Drag mit
   `DND_DASHBOARD_ELEMENT`); `QdDashboard.onDrop` erweitern.
6. Mock-Backend: Validierung von `position_json` anpassen.
7. Sicherheit: Externe Inhalte (URLs, HTML) immer prüfen bzw. bereinigen.

### Eingebaute Visualisierung anpassen, ohne zu forken

Mit `registerVizType` ein Plugin mit **gleichem** `type` registrieren. Es ersetzt das eingebaute. Teile
lassen sich übernehmen:

```ts
import { getVizPlugin, registerVizType, type VizPlugin } from '@jentsch/quasar-dashboard'

const bar = getVizPlugin('bar')!
registerVizType({
  ...bar,
  icon: 'stacked_bar_chart',
  defaults: () => ({ ...bar.defaults(), stack: 'stack', show_value: true }),
} as VizPlugin)
```

## 14.4 Häufige Stolpersteine

| Problem                                         | Ursache / Lösung                                                                                                         |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `DataCloneError` bei `structuredClone`          | reaktive Proxies; `clone()` aus `utils/clone.ts` verwenden                                                               |
| Komponente findet API nicht                     | außerhalb der App erzeugt; Plugin installiert?                                                                           |
| Neuer Text erscheint als Schlüssel              | in `en.ts` **und** `de.ts` ergänzt? Pfad unter `qd.` korrekt?                                                            |
| ESLint `no-restricted-imports`                  | Fremdbibliothek außerhalb ihrer Kapsel importiert                                                                        |
| ECharts-Warnung „Can't get DOM width or height“ | Container ohne Größe; Höhe des Elternelements prüfen                                                                     |
| Typfehler mit optionalen Props                  | `exactOptionalPropertyTypes`: optionale Props als `T \| undefined` deklarieren oder bedingt spreizen (`...(x && { x })`) |
| Wackelige Browser-/E2E-Tests                    | Testid kommt mehrfach vor (Galerie und Vorschau) → Locator einschränken; auf Zustände statt Zeiten warten                |
