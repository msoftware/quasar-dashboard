type Translate = (key: string, values?: Record<string, unknown>) => string

/** Localized label of a refresh interval in seconds (0 = off). */
export function formatInterval(seconds: number, t: Translate): string {
  if (!seconds) return t('qd.refresh.off')
  if (seconds % 3600 === 0)
    return seconds === 3600 ? t('qd.refresh.hour') : t('qd.refresh.hours', { n: seconds / 3600 })
  if (seconds % 60 === 0)
    return seconds === 60 ? t('qd.refresh.minute') : t('qd.refresh.minutes', { n: seconds / 60 })
  return t('qd.refresh.seconds', { n: seconds })
}

export const MIN_CUSTOM_INTERVAL = 10
