<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AppLayout from '@/layouts/AppLayout.vue'
import { usePreferencesStore } from '@/stores/preferences'

const route = useRoute()
const preferences = usePreferencesStore()
const { locale } = useI18n()
const isHud = computed(() => route.path === '/hud')

watch(
  () => preferences.locale,
  (value) => {
    locale.value = value
    document.documentElement.lang = preferences.htmlLang
  },
  { immediate: true },
)
</script>

<template>
  <UApp :toaster="{ position: 'bottom-right' }">
    <RouterView v-if="isHud" />
    <AppLayout v-else />
  </UApp>
</template>
