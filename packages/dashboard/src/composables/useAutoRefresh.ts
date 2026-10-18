import {
  getCurrentScope,
  onScopeDispose,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'

/** The part of `document` the composable needs (injectable for tests). */
export interface VisibilitySource {
  readonly visibilityState: DocumentVisibilityState
  addEventListener(type: 'visibilitychange', listener: () => void): void
  removeEventListener(type: 'visibilitychange', listener: () => void): void
}

export interface UseAutoRefreshOptions {
  /** Injectable document (tests). */
  document?: VisibilitySource
}

export interface UseAutoRefreshReturn {
  /** Time of the last completed refresh cycle. */
  lastRefreshed: Ref<Date | null>
  /** A cycle is currently running. */
  running: Ref<boolean>
  /** Number of completed cycles. */
  cycles: Ref<number>
  stop: () => void
  /** Restarts the timer (e.g. after a manual refresh). */
  restart: () => void
}

/**
 * Periodic refresh with a `setTimeout` chain (no `setInterval`): the next cycle is scheduled only
 * after the previous callback (all requests) finished. While the document is hidden nothing runs;
 * when it becomes visible again an overdue cycle runs immediately (FR-REF-3).
 *
 * @param intervalSec interval in seconds, `0` = off (reactive)
 * @param callback refresh, may return a promise
 */
export function useAutoRefresh(
  intervalSec: MaybeRefOrGetter<number>,
  callback: () => unknown,
  options: UseAutoRefreshOptions = {},
): UseAutoRefreshReturn {
  const doc = options.document ?? (typeof document === 'undefined' ? undefined : document)
  const lastRefreshed = ref<Date | null>(null)
  const running = ref(false)
  const cycles = ref(0)
  let timer: ReturnType<typeof setTimeout> | null = null
  let dueAt: number | null = null
  let overdue = false
  let stopped = false

  const isHidden = () => doc?.visibilityState === 'hidden'

  function clear(): void {
    if (timer !== null) clearTimeout(timer)
    timer = null
    dueAt = null
  }

  function schedule(): void {
    clear()
    overdue = false
    const sec = toValue(intervalSec)
    if (stopped || !Number.isFinite(sec) || sec <= 0) return
    const ms = sec * 1000
    dueAt = Date.now() + ms
    timer = setTimeout(tick, ms)
  }

  async function tick(): Promise<void> {
    timer = null
    if (stopped) return
    if (isHidden()) {
      // pause: run as soon as the page becomes visible again
      overdue = true
      return
    }
    running.value = true
    try {
      await callback()
    } catch {
      // errors are shown by the charts themselves; keep refreshing
    } finally {
      running.value = false
      cycles.value += 1
      lastRefreshed.value = new Date()
      schedule()
    }
  }

  function onVisibility(): void {
    if (isHidden() || stopped || running.value) return
    if (overdue || (dueAt !== null && Date.now() >= dueAt)) {
      clear()
      void tick()
    }
  }

  doc?.addEventListener('visibilitychange', onVisibility)
  const stopWatch = watch(() => toValue(intervalSec), schedule, { immediate: true })

  function stop(): void {
    stopped = true
    clear()
    stopWatch()
    doc?.removeEventListener('visibilitychange', onVisibility)
  }

  if (getCurrentScope()) onScopeDispose(stop)

  return { lastRefreshed, running, cycles, stop, restart: schedule }
}
