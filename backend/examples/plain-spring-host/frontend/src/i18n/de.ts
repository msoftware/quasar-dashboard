import type { AppMessages } from './en'

const de: AppMessages = {
  app: {
    title: 'Bestellungen',
    menu: 'Navigation umschalten',
    navLabel: 'Hauptnavigation',
    reportingSection: 'Auswertungen',
    logout: 'Abmelden',
    sessionExpired: 'Die Sitzung ist abgelaufen. Bitte erneut anmelden.',
    nav: {
      orders: 'Bestellungen',
      reports: 'Berichte',
      dashboards: 'Dashboards',
      charts: 'Charts',
      explore: 'Chart-Builder',
      datasets: 'Datasets',
    },
    login: {
      title: 'Anmelden',
      username: 'Benutzername',
      password: 'Passwort',
      submit: 'Anmelden',
      failed: 'Benutzername oder Passwort ist falsch.',
      unavailable: 'Der Server ist nicht erreichbar.',
      hint: 'Demo-Benutzer (Passwort = Name): viewer, editor, clerk',
    },
    orders: {
      title: 'Bestellungen',
      orderLines: 'Bestellpositionen',
      loadFailed: 'Die Bestellungen konnten nicht geladen werden.',
      revenueTotal: 'Nettoumsatz',
      revenueByRegion: 'Nettoumsatz je Region',
    },
    reports: {
      title: 'Berichte',
      intro: 'Die veröffentlichten Dashboards.',
      empty: 'Es ist noch kein Dashboard veröffentlicht.',
      loadFailed: 'Die Berichte konnten nicht geladen werden.',
    },
    forbidden: {
      title: 'Kein Zugriff',
      text: 'Dein Benutzer darf diese Seite nicht öffnen.',
    },
    notFound: 'Seite nicht gefunden',
    goHome: 'Zur Startseite',
  },
}
export default de
