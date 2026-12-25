<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  formatLegalDate,
  getLegalDoc,
  type LegalLocale,
  type LegalSlug,
} from '@/lib/legal'
import { SITE_LINKS } from '@/lib/site'
import { usePreferencesStore } from '@/stores/preferences'

const props = defineProps<{
  slug: LegalSlug
}>()

const { t } = useI18n()
const router = useRouter()
const preferences = usePreferencesStore()

const result = computed(() => getLegalDoc(props.slug, preferences.locale))
const doc = computed(() => result.value.doc)
const actualLocale = computed(() => result.value.actualLocale)
const languages = computed(() => {
  const labels: Record<LegalLocale, string> = {
    'zh-CN': '简体中文',
    'en-US': 'English',
  }
  return result.value.available.map((code) => ({
    code,
    label: labels[code],
    disabled: preferences.realm === 'cn' && code === 'en-US',
  }))
})

useHead({
  title: computed(() => doc.value?.title ?? t(`legal.${props.slug}Title`)),
  meta: [
    {
      name: 'description',
      content: computed(() => doc.value?.description ?? t(`legal.${props.slug}Description`)),
    },
  ],
})

const related = computed(() => {
  const items: Array<{ key: LegalSlug | 'home'; label: string; icon: string; to: { name: string } }> = [
    { key: 'privacy', label: t('legal.privacyTitle'), icon: 'i-tabler-shield-check', to: { name: 'privacy' } },
    { key: 'terms', label: t('legal.termsTitle'), icon: 'i-tabler-file-text', to: { name: 'terms' } },
    { key: 'home', label: t('legal.backHome'), icon: 'i-tabler-home', to: { name: 'home' } },
  ]
  return items.filter((item) => item.key !== props.slug)
})

function switchLanguage(code: LegalLocale) {
  if (code === actualLocale.value) return
  if (preferences.realm === 'cn' && code === 'en-US') return
  preferences.setLocale(code)
}

function onContentClick(event: MouseEvent) {
  const target = event.target instanceof Element ? event.target.closest('a') : null
  if (!target) return
  const href = target.getAttribute('href')
  if (!href) return
  if (href.startsWith('/') && !href.startsWith('//')) {
    event.preventDefault()
    void router.push(href)
    return
  }
  if (/^https?:/i.test(href)) {
    target.setAttribute('target', '_blank')
    target.setAttribute('rel', 'noopener noreferrer')
  }
}
</script>

<template>
  <div v-if="doc" class="mx-auto w-full max-w-5xl" data-testid="legal-page">
    <header class="rounded-2xl border border-default bg-elevated/20 p-5 sm:p-8">
      <p class="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
        {{ t('legal.eyebrow') }}
      </p>
      <div class="mt-3 flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted sm:text-3xl" data-testid="legal-title">
          {{ doc.title }}
        </h1>
        <UBadge color="neutral" variant="soft" size="sm" data-testid="legal-version">
          {{ t('legal.versionLabel', { version: doc.version }) }}
        </UBadge>
      </div>
      <p class="mt-3 max-w-2xl text-sm leading-6 text-muted">{{ doc.description }}</p>
      <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
        <span class="inline-flex items-center gap-1.5">
          <UIcon name="i-tabler-history" class="size-3.5" />
          {{ t('legal.updated') }} {{ formatLegalDate(doc.updated, actualLocale) }}
        </span>
        <span class="inline-flex items-center gap-1.5">
          <UIcon name="i-tabler-calendar-check" class="size-3.5" />
          {{ t('legal.effectiveDate') }} {{ formatLegalDate(doc.effectiveDate, actualLocale) }}
        </span>
      </div>

      <div v-if="languages.length > 1" class="mt-5 flex flex-wrap items-center gap-2">
        <span class="text-xs text-muted">{{ t('legal.versions') }}</span>
        <UButton
          v-for="language in languages"
          :key="language.code"
          size="xs"
          :variant="language.code === actualLocale ? 'solid' : 'outline'"
          :color="language.code === actualLocale ? 'primary' : 'neutral'"
          :disabled="language.disabled"
          :title="language.disabled ? t('nav.cnForcesZh') : undefined"
          :data-testid="`legal-lang-${language.code === 'zh-CN' ? 'zh' : 'en'}`"
          @click="switchLanguage(language.code)"
        >
          {{ language.label }}
        </UButton>
      </div>
    </header>

    <div class="mt-6 grid gap-8 xl:grid-cols-[minmax(0,1fr)_200px] xl:gap-10">
      <article class="min-w-0 rounded-2xl border border-default bg-default p-5 sm:p-8">
        <p
          v-if="result.isFallback"
          class="mb-5 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs leading-5 text-warning"
          data-testid="legal-fallback-notice"
        >
          {{ t('legal.fallbackNotice') }}
        </p>
        <p
          class="mb-6 border-b border-default pb-5 text-xs leading-5 text-muted"
          data-testid="legal-authoritative"
        >
          {{ t('legal.authoritative') }}
        </p>

        <!-- eslint-disable-next-line vue/no-v-html -->
        <div class="legal-content" data-testid="legal-content" @click="onContentClick" v-html="doc.html" />

        <div class="mt-10 border-t border-default pt-6">
          <p class="text-xs font-semibold tracking-[0.14em] text-muted uppercase">
            {{ t('legal.related') }}
          </p>
          <div class="mt-3 grid gap-2.5 sm:grid-cols-2">
            <RouterLink
              v-for="link in related"
              :key="link.key"
              :to="link.to"
              class="group flex items-center justify-between gap-3 rounded-xl border border-default px-4 py-3 text-sm font-medium text-toned transition-colors hover:border-primary/40 hover:text-primary"
              :data-testid="`legal-related-${link.key}`"
            >
              <span class="inline-flex items-center gap-2">
                <UIcon :name="link.icon" class="size-4" />
                {{ link.label }}
              </span>
              <UIcon
                name="i-tabler-arrow-right"
                class="size-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
              />
            </RouterLink>
          </div>
          <p class="mt-5 text-xs leading-5 text-muted">
            {{ t('legal.contact') }}
            <a
              :href="`mailto:${SITE_LINKS.email}`"
              class="font-medium text-primary hover:underline"
            >
              {{ SITE_LINKS.email }}
            </a>
          </p>
        </div>
      </article>

      <aside v-if="doc.toc.length" class="hidden xl:block">
        <nav
          class="sticky top-24 rounded-2xl border border-default bg-elevated/20 p-4"
          :aria-label="t('legal.toc')"
          data-testid="legal-toc"
        >
          <p class="text-xs font-semibold tracking-[0.14em] text-muted uppercase">
            {{ t('legal.toc') }}
          </p>
          <ul class="mt-3 space-y-1 border-s border-default">
            <li v-for="item in doc.toc" :key="item.id">
              <a
                :href="`#${item.id}`"
                class="block border-s-2 border-transparent py-0.5 text-xs leading-5 text-muted transition-colors hover:border-primary hover:text-primary"
                :class="item.depth === 3 ? 'ps-5' : 'ps-3'"
              >
                {{ item.text }}
              </a>
            </li>
          </ul>
        </nav>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.legal-content :deep(h2) {
  margin-top: 2rem;
  margin-bottom: 0.75rem;
  scroll-margin-top: 5.5rem;
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1.5;
  color: var(--ui-text-highlighted);
}

.legal-content :deep(h2:first-child) {
  margin-top: 0;
}

.legal-content :deep(h3) {
  margin-top: 1.5rem;
  margin-bottom: 0.5rem;
  scroll-margin-top: 5.5rem;
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}

.legal-content :deep(p) {
  margin: 0.75rem 0;
  font-size: 0.875rem;
  line-height: 1.8;
  color: var(--ui-text-toned);
}

.legal-content :deep(strong) {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}

.legal-content :deep(ul),
.legal-content :deep(ol) {
  margin: 0.75rem 0;
  padding-left: 1.35rem;
  font-size: 0.875rem;
  line-height: 1.8;
  color: var(--ui-text-toned);
}

.legal-content :deep(ul) {
  list-style: disc;
}

.legal-content :deep(ol) {
  list-style: decimal;
}

.legal-content :deep(li) {
  margin: 0.35rem 0;
  padding-left: 0.15rem;
}

.legal-content :deep(li::marker) {
  color: var(--ui-text-muted);
}

.legal-content :deep(a) {
  color: var(--ui-primary);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.legal-content :deep(code) {
  padding: 0.125rem 0.35rem;
  border-radius: 0.375rem;
  background: var(--ui-bg-muted);
  color: var(--ui-text-highlighted);
  font-size: 0.8125rem;
  word-break: break-word;
}

.legal-content :deep(.legal-table-wrap) {
  margin: 1rem 0;
  overflow-x: auto;
  border: 1px solid var(--ui-border);
  border-radius: 0.75rem;
}

.legal-content :deep(table) {
  width: 100%;
  min-width: 32rem;
  border-collapse: collapse;
  font-size: 0.8125rem;
  line-height: 1.65;
}

.legal-content :deep(th) {
  padding: 0.625rem 0.75rem;
  border-bottom: 1px solid var(--ui-border);
  background: var(--ui-bg-elevated);
  color: var(--ui-text-highlighted);
  font-weight: 600;
  text-align: left;
  white-space: nowrap;
}

.legal-content :deep(td) {
  padding: 0.625rem 0.75rem;
  border-bottom: 1px solid var(--ui-border);
  color: var(--ui-text-toned);
  vertical-align: top;
}

.legal-content :deep(tbody tr:last-child td) {
  border-bottom: 0;
}

.legal-content :deep(hr) {
  margin: 1.5rem 0;
  border: 0;
  border-top: 1px solid var(--ui-border);
}

.legal-content :deep(blockquote) {
  margin: 1rem 0;
  padding: 0.25rem 0 0.25rem 1rem;
  border-left: 3px solid var(--ui-border);
  color: var(--ui-text-muted);
}
</style>
