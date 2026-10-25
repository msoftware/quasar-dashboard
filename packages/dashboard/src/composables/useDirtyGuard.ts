import { getCurrentInstance, onBeforeUnmount, onMounted, toValue, type MaybeRefOrGetter } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'

/** Minimal router surface (vue-router is an optional peer and never imported). */
interface RouterLike {
  beforeEach(guard: (to: unknown, from: unknown) => unknown): () => void
  currentRoute: { value: { fullPath: string } }
}

export interface UseDirtyGuardOptions {
  /** Called whenever leaving was requested while dirty (e.g. to emit `leave-request`). */
  onLeaveRequest?: () => void
  /**
   * Query keys the component writes itself (e.g. `native_filters`): a route change on the same path
   * that only changes these keys is no leaving.
   */
  ignoreQueryKeys?: string[]
}

interface RouteLike {
  fullPath?: string
  path?: string
  hash?: string
  query?: Record<string, unknown>
}

/** Same path and hash, and the query differs at most in `ignored` keys. */
function onlyIgnoredQueryChanged(to: RouteLike, from: RouteLike, ignored: string[]): boolean {
  if (ignored.length === 0 || to.path === undefined || to.path !== from.path) return false
  if ((to.hash ?? '') !== (from.hash ?? '')) return false
  const a = to.query ?? {}
  const b = from.query ?? {}
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((k) => !ignored.includes(k))
    .every((k) => JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null))
}

/**
 * Asks for confirmation before unsaved changes get lost (FR-GEN-4): route changes (if the host
 * uses vue-router) and closing/reloading the browser tab. `confirmLeave()` can be used by hosts
 * without router.
 */
export function useDirtyGuard(
  dirty: MaybeRefOrGetter<boolean>,
  options: UseDirtyGuardOptions = {},
) {
  const $q = useQuasar()
  const { t } = useI18n()
  const instance = getCurrentInstance()
  let removeGuard: (() => void) | null = null
  let dialogOpen: Promise<boolean> | null = null

  function confirmLeave(): Promise<boolean> {
    if (!toValue(dirty)) return Promise.resolve(true)
    options.onLeaveRequest?.()
    if (dialogOpen) return dialogOpen
    dialogOpen = new Promise<boolean>((resolve) => {
      $q.dialog({
        title: t('qd.dashboard.leave.title'),
        message: t('qd.dashboard.leave.message'),
        persistent: true,
        ok: {
          label: t('qd.dashboard.leave.leave'),
          color: 'negative',
          flat: true,
          'data-testid': 'qd-leave-confirm',
        },
        cancel: {
          label: t('qd.dashboard.leave.stay'),
          color: 'primary',
          flat: true,
          'data-testid': 'qd-leave-cancel',
        },
      })
        .onOk(() => resolve(true))
        .onCancel(() => resolve(false))
        .onDismiss(() => (dialogOpen = null))
    })
    return dialogOpen
  }

  function onBeforeUnload(e: BeforeUnloadEvent): void {
    if (!toValue(dirty)) return
    e.preventDefault()
    e.returnValue = ''
  }

  onMounted(() => {
    const router = instance?.appContext.config.globalProperties.$router as RouterLike | undefined
    if (router && typeof router.beforeEach === 'function') {
      removeGuard = router.beforeEach(async (to, from) => {
        const target = to as RouteLike
        const source = from as RouteLike
        if (!toValue(dirty) || target.fullPath === source.fullPath) return true
        if (onlyIgnoredQueryChanged(target, source, options.ignoreQueryKeys ?? [])) return true
        return confirmLeave()
      })
    }
    window.addEventListener('beforeunload', onBeforeUnload)
  })

  onBeforeUnmount(() => {
    removeGuard?.()
    removeGuard = null
    window.removeEventListener('beforeunload', onBeforeUnload)
  })

  return { confirmLeave }
}
