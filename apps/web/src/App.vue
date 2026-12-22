<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterView } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useI18n } from 'vue-i18n'
import AppHeader from '@/components/AppHeader.vue'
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
    lang: computed(() => preferences.locale),
  },
  titleTemplate: (title) =>
    title
      ? `${title} | ${t('common.brandName')}`
      : `${t('common.appName')} | ${t('common.brandName')}`,
})
</script>

<template>
  <UApp>
    <div class="flex min-h-screen flex-col bg-default text-default">
      <AppHeader />
      <main class="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:py-10">
        <RouterView v-slot="{ Component }">
          <Transition name="page" mode="out-in">
            <component :is="Component" />
          </Transition>
        </RouterView>
      </main>
      <footer class="border-t border-default py-4 text-center text-xs text-muted">
        {{ t('common.appName') }} · {{ t('common.brandName') }}
      </footer>
    </div>
  </UApp>
</template>
