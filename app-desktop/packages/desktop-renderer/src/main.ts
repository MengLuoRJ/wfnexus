import { disableIconRequests } from './icons'
import './assets/main.css'

import { createApp, type Plugin } from 'vue'
import { createPinia } from 'pinia'
import { VueQueryPlugin } from '@tanstack/vue-query'
import ui from '@nuxt/ui/vue-plugin'

import App from './App.vue'
import router from './router'
import { i18n } from './i18n'
import { queryClient } from './lib/query'
import { usePreferencesStore } from './stores/preferences'
import { useSessionStore } from './stores/session'

disableIconRequests()

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)
app.use(i18n as unknown as Plugin)
app.use(ui)
app.use(VueQueryPlugin, { queryClient })
app.use(router)

const preferences = usePreferencesStore(pinia)
void preferences.initialize().finally(() => {
  const session = useSessionStore(pinia)
  void session.initialize()
  app.mount('#app')
})
