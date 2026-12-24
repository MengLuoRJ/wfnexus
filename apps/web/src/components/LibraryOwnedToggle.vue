<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const props = withDefaults(
  defineProps<{
    owned: boolean
    pending?: boolean
    size?: 'sm' | 'md'
    testId?: string
  }>(),
  { pending: false, size: 'sm', testId: undefined },
)

const emit = defineEmits<{
  toggle: []
}>()

const { t } = useI18n()
const label = computed(() =>
  props.owned ? t('library.collection.owned') : t('library.collection.markOwned'),
)
</script>

<template>
  <button
    type="button"
    class="inline-flex shrink-0 items-center gap-1 rounded-full border font-medium transition-colors disabled:cursor-wait disabled:opacity-60"
    :class="[
      size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm',
      owned
        ? 'border-primary bg-primary/15 text-primary'
        : 'border-default bg-elevated/30 text-muted hover:border-primary/40 hover:text-highlighted',
    ]"
    :disabled="pending"
    :aria-pressed="owned"
    :data-testid="testId"
    @click.stop="emit('toggle')"
  >
    <UIcon :name="owned ? 'i-tabler-square-check-filled' : 'i-tabler-square-plus'" class="size-4" />
    <span>{{ label }}</span>
  </button>
</template>
