<template>
  <q-layout view="lHh Lpr lFf">
    <q-header elevated>
      <q-toolbar>
        <q-btn flat dense round icon="menu" :aria-label="t('app.menu')" @click="drawer = !drawer" />
        <q-toolbar-title>{{ t('app.title') }}</q-toolbar-title>
        <q-badge v-if="mock" color="deep-orange-10" class="q-mr-md" data-testid="demo-mock-badge">
          {{ t('app.mockBadge') }}
        </q-badge>
        <!-- active button: fixed dark blue, the dark-mode primary (#90caf9) is unreadable on white -->
        <q-btn-toggle
          :model-value="locale"
          dense
          unelevated
          no-caps
          toggle-color="white"
          toggle-text-color="blue-10"
          text-color="white"
          :options="languageOptions"
          :aria-label="t('app.language')"
          class="q-mr-sm"
          @update:model-value="setLocale"
        />
        <q-btn
          flat
          round
          dense
          :icon="$q.dark.isActive ? 'light_mode' : 'dark_mode'"
          :aria-label="t('app.darkMode')"
          data-testid="demo-dark-toggle"
          @click="$q.dark.toggle()"
        />
      </q-toolbar>
    </q-header>

    <q-drawer v-model="drawer" show-if-above bordered :width="232">
      <q-list tag="nav" role="navigation" padding :aria-label="t('app.navLabel')">
        <q-item
          v-for="link in links"
          :key="link.name"
          v-ripple
          clickable
          active-class="text-primary demo-nav--active"
          :to="{ name: link.name }"
          :exact="link.name === 'home'"
          :data-testid="`demo-nav-${link.name}`"
        >
          <q-item-section avatar><q-icon :name="link.icon" /></q-item-section>
          <q-item-section>{{ t(`app.nav.${link.name}`) }}</q-item-section>
        </q-item>
      </q-list>
    </q-drawer>

    <q-page-container>
      <router-view />
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { MOCK_API } from '@/mock-mode'
import { setLocale } from '@/boot/i18n'

const { t, locale } = useI18n()
const drawer = ref(false)
const mock = computed(() => MOCK_API)
const languageOptions = [
  { label: 'DE', value: 'de', attrs: { 'data-testid': 'demo-lang-de' } },
  { label: 'EN', value: 'en', attrs: { 'data-testid': 'demo-lang-en' } },
]
const links = [
  { name: 'home', icon: 'home' },
  { name: 'datasets', icon: 'table_view' },
  { name: 'charts', icon: 'insert_chart' },
  { name: 'explore', icon: 'query_stats' },
  { name: 'dashboards', icon: 'dashboard' },
  { name: 'playground', icon: 'science' },
] as const
</script>

<style lang="scss">
.demo-nav--active {
  background: color-mix(in srgb, var(--q-primary) 10%, transparent);
}
</style>
