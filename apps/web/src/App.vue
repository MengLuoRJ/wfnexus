<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterView } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useI18n } from 'vue-i18n'
import AppHeader from '@/components/AppHeader.vue'
import AppFooter from '@/components/AppFooter.vue'
import InPageNotificationHost from '@/components/InPageNotificationHost.vue'
import NotificationBridge from '@/components/NotificationBridge.vue'
import { usePreferencesStore } from '@/stores/preferences'

const { t, locale } = useI18n()
const preferences = usePreferencesStore()

watch(
  () => preferences.locale,
  (value) => {
    locale.value = value
  },
  { immediate: true },
)

useHead({
  htmlAttrs: {
    lang: computed(() => preferences.htmlLang),
  },
  titleTemplate: (title) =>
    title
      ? `${title} | ${t('common.titleSuffix')}`
      : t('common.titleSuffix'),
})
</script>

<template>
  <UApp :toaster="{ position: 'bottom-right' }">
    <div class="flex min-h-screen flex-col bg-default text-default">
      <NotificationBridge />
      <AppHeader />
      <main class="mx-auto w-full max-w-[1440px] flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <RouterView v-slot="{ Component }">
          <Transition name="page" mode="out-in">
            <component :is="Component" />
          </Transition>
        </RouterView>
      </main>
      <AppFooter />
      <InPageNotificationHost />
    </div>
  </UApp>
</template>
