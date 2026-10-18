import type { DemoMessages } from './en'

const de: DemoMessages = {
  app: {
    title: 'Quasar Dashboard',
    mockBadge: 'Mock-API',
    language: 'Sprache',
    darkMode: 'Dunkelmodus umschalten',
    menu: 'Navigation umschalten',
    navLabel: 'Hauptnavigation',
    nav: {
      home: 'Start',
      datasets: 'Datasets',
      charts: 'Charts',
      explore: 'Chart-Builder',
      dashboards: 'Dashboards',
      playground: 'Spielwiese',
    },
    home: {
      intro:
        'Eine Superset-ähnliche Dashboard-Bibliothek für Quasar 2 – Datasets, Chart-Builder und Dashboards.',
      datasets: 'Datasets durchsuchen und Daten in der Vorschau ansehen.',
      charts: 'Alle gespeicherten Charts.',
      explore: 'Einen Chart aus Metriken, Dimensionen und Filtern erstellen.',
      dashboards: 'Charts im Raster anordnen, mit nativen Filtern und Auto-Refresh.',
      playground: 'Alle Visualisierungstypen mit Fixture-Daten.',
      resetMock: 'Mock-Daten zurücksetzen',
      resetDone: 'Mock-Daten zurückgesetzt',
    },
    playground: {
      title: 'Komponenten-Spielwiese',
      fixture: 'Fixture-Daten (Sales-Dataset aus dem Seed)',
    },
    notFound: 'Seite nicht gefunden',
    goHome: 'Zur Startseite',
  },
}
export default de
