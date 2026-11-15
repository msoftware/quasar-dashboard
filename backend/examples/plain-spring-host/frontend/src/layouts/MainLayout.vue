<template>
  <q-layout view="lHh Lpr lFf">
    <q-header elevated>
      <q-toolbar>
        <q-btn flat dense round icon="menu" :aria-label="t('app.menu')" @click="drawer = !drawer" />
        <q-toolbar-title>{{ t('app.title') }}</q-toolbar-title>
        <span class="q-mr-sm" data-testid="app-user">{{ session.user?.name }}</span>
        <q-btn
          flat
          dense
          no-caps
          icon="logout"
          :label="t('app.logout')"
          data-testid="app-logout"
          @click="logout"
        />
      </q-toolbar>
    </q-header>

    <q-drawer v-model="drawer" show-if-above bordered :width="232">
      <q-list tag="nav" role="navigation" padding :aria-label="t('app.navLabel')">
        <q-item
          v-ripple
          clickable
          exact
          active-class="text-primary app-nav--active"
          :to="{ name: 'orders' }"
          data-testid="app-nav-orders"
        >
          <q-item-section avatar><q-icon name="receipt_long" /></q-item-section>
          <q-item-section>{{ t('app.nav.orders') }}</q-item-section>
        </q-item>

        <!-- new: the entries of the dashboard pages, depending on the roles of the user -->
        <template v-if="biLinks.length > 0">
          <q-separator spaced />
          <q-item-label header>{{ t('app.reportingSection') }}</q-item-label>
          <q-item
            v-for="link in biLinks"
            :key="link.name"
            v-ripple
            clickable
            exact
            active-class="text-primary app-nav--active"
            :to="{ name: link.name }"
            :data-testid="`app-nav-${link.name}`"
          >
            <q-item-section avatar><q-icon :name="link.icon" /></q-item-section>
            <q-item-section>{{ t(`app.nav.${link.name}`) }}</q-item-section>
          </q-item>
        </template>
      </q-list>
    </q-drawer>

    <q-page-container>
      <router-view />
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useSessionStore } from '@/stores/session'

const { t } = useI18n()
const $q = useQuasar()
const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const drawer = ref(false)

const VIEWER_LINKS = [{ name: 'reports', icon: 'summarize' }] as const
const EDITOR_LINKS = [
  { name: 'dashboards', icon: 'dashboard' },
  { name: 'charts', icon: 'insert_chart' },
  { name: 'explore', icon: 'query_stats' },
  { name: 'datasets', icon: 'table_view' },
] as const

const biLinks = computed(() => [
  ...(session.isViewer ? VIEWER_LINKS : []),
  ...(session.isEditor ? EDITOR_LINKS : []),
])

let loggingOut = false

async function logout(): Promise<void> {
  loggingOut = true
  await session.logout()
  await router.replace({ name: 'login' })
}

// the backend answered 401 (see boot/dashboard.ts): back to the login, then return to this page
watch(
  () => session.loggedIn,
  (loggedIn) => {
    if (loggedIn || loggingOut) return
    $q.notify({ type: 'warning', message: t('app.sessionExpired') })
    void router.replace({ name: 'login', query: { redirect: route.fullPath } })
  },
)
</script>

<style lang="scss">
.app-nav--active {
  background: color-mix(in srgb, var(--q-primary) 10%, transparent);
}
</style>
