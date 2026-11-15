<template>
  <q-layout view="hHh lpR fFf">
    <q-page-container>
      <q-page class="flex flex-center">
        <q-card flat bordered class="app-login">
          <q-form data-testid="app-login-form" @submit.prevent="submit">
            <q-card-section>
              <h1 class="text-h5 q-my-none">{{ t('app.login.title') }}</h1>
            </q-card-section>
            <q-card-section class="q-gutter-md q-pt-none">
              <q-banner
                v-if="error"
                dense
                rounded
                class="bg-negative text-white"
                role="alert"
                data-testid="app-login-error"
              >
                {{ error }}
              </q-banner>
              <q-input
                v-model="username"
                outlined
                autofocus
                autocomplete="username"
                :label="t('app.login.username')"
                data-testid="app-login-username"
              />
              <q-input
                v-model="password"
                outlined
                type="password"
                autocomplete="current-password"
                :label="t('app.login.password')"
                data-testid="app-login-password"
              />
              <div class="text-caption text-grey-8">{{ t('app.login.hint') }}</div>
            </q-card-section>
            <q-card-actions align="right" class="q-px-md q-pb-md">
              <q-btn
                unelevated
                no-caps
                color="primary"
                type="submit"
                :loading="busy"
                :label="t('app.login.submit')"
                data-testid="app-login-submit"
              />
            </q-card-actions>
          </q-form>
        </q-card>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useSessionStore } from '@/stores/session'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSessionStore()

const username = ref('')
const password = ref('')
const error = ref('')
const busy = ref(false)

/** Where the user wanted to go; only paths inside the app. */
function target(): string {
  const redirect = route.query.redirect
  return typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//')
    ? redirect
    : '/'
}

async function submit(): Promise<void> {
  busy.value = true
  error.value = ''
  try {
    if (await session.login(username.value, password.value)) await router.replace(target())
    else error.value = t('app.login.failed')
  } catch {
    error.value = t('app.login.unavailable')
  } finally {
    busy.value = false
  }
}
</script>

<style lang="scss">
.app-login {
  width: min(380px, 92vw);
}
</style>
