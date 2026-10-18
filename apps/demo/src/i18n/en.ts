const en = {
  app: {
    title: 'Quasar Dashboard',
    mockBadge: 'Mock API',
    language: 'Language',
    darkMode: 'Toggle dark mode',
    menu: 'Toggle navigation',
    navLabel: 'Main navigation',
    nav: {
      home: 'Home',
      datasets: 'Datasets',
      charts: 'Charts',
      explore: 'Chart builder',
      dashboards: 'Dashboards',
      playground: 'Playground',
    },
    home: {
      intro:
        'A Superset-like dashboard library for Quasar 2 – datasets, chart builder and dashboards.',
      datasets: 'Browse datasets and preview their data.',
      charts: 'All saved charts.',
      explore: 'Build a chart from metrics, dimensions and filters.',
      dashboards: 'Arrange charts in a grid with native filters and auto refresh.',
      playground: 'Every visualization type with fixture data.',
      resetMock: 'Reset mock data',
      resetDone: 'Mock data reset',
    },
    playground: {
      title: 'Component playground',
      fixture: 'Fixture data (seeded sales dataset)',
    },
    notFound: 'Page not found',
    goHome: 'Go home',
  },
}
export default en
export type DemoMessages = typeof en
