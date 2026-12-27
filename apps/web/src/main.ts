import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { createHead } from '@unhead/vue/client'
import ui from '@nuxt/ui/vue-plugin'
import { MotionPlugin } from '@vueuse/motion'

import App from './App.vue'
import { i18n } from './i18n'
import { queryClient } from './lib/query'
import { setupSentry } from './plugins/sentry'
import router from './router'
import { initOfflineCache } from '@/lib/offline/cache'
import { initOfflineSession, onOfflineRevalidated } from '@/lib/offline/session'
import { registerPersonalOfflineSync } from '@/lib/offline/personalApi'

const app = createApp(App)

app.use(createPinia())
app.use(createHead())
app.use(ui)
app.use(MotionPlugin)
app.use(i18n)
app.use(VueQueryPlugin, { queryClient })
app.use(router)
initOfflineSession()
void initOfflineCache()
registerPersonalOfflineSync()
onOfflineRevalidated(() => queryClient.invalidateQueries())
setupSentry(app)

app.mount('#app')
