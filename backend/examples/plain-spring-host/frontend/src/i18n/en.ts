const en = {
  app: {
    title: 'Orders',
    menu: 'Toggle navigation',
    navLabel: 'Main navigation',
    reportingSection: 'Reporting',
    logout: 'Log out',
    sessionExpired: 'Your session has ended. Please log in again.',
    nav: {
      orders: 'Orders',
      reports: 'Reports',
      dashboards: 'Dashboards',
      charts: 'Charts',
      explore: 'Chart builder',
      datasets: 'Datasets',
    },
    login: {
      title: 'Log in',
      username: 'User name',
      password: 'Password',
      submit: 'Log in',
      failed: 'User name or password is wrong.',
      unavailable: 'The server cannot be reached.',
      hint: 'Demo users (password = name): viewer, editor, clerk',
    },
    orders: {
      title: 'Orders',
      orderLines: 'Order lines',
      loadFailed: 'The orders could not be loaded.',
      revenueTotal: 'Net revenue',
      revenueByRegion: 'Net revenue by region',
    },
    reports: {
      title: 'Reports',
      intro: 'The published dashboards.',
      empty: 'No dashboard has been published yet.',
      loadFailed: 'The reports could not be loaded.',
    },
    forbidden: {
      title: 'No access',
      text: 'Your user may not open this page.',
    },
    notFound: 'Page not found',
    goHome: 'Back to the start page',
  },
}

export type AppMessages = typeof en
export default en
