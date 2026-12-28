<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'
import { SITE_LINKS, resolveFilingRecords } from '@/lib/site'

interface FooterLink {
  label: string
  to?: RouteLocationRaw
  href?: string
  title?: string
}

interface FooterColumn {
  title: string
  wide?: boolean
  links: FooterLink[]
}

const { t } = useI18n()
const filingRecords = resolveFilingRecords(import.meta.env)

const columns = computed<FooterColumn[]>(() => [
  {
    title: t('footer.columns.product'),
    links: [
      { label: t('footer.links.download') },
      { label: t('footer.links.changelog') },
      { label: t('footer.links.status'), href: SITE_LINKS.status },
    ],
  },
  {
    title: t('footer.columns.features'),
    wide: true,
    links: [
      { label: t('footer.links.worldState'), to: { name: 'world-state' } },
      { label: t('footer.links.fissures'), to: { name: 'fissures' } },
      { label: t('footer.links.database'), to: { name: 'codex-items' } },
      { label: t('footer.links.codex'), to: { name: 'codex-home' } },
      { label: t('footer.links.builds'), to: { name: 'community', query: { tab: 'builds' } } },
      { label: t('footer.links.guides'), to: { name: 'community', query: { tab: 'guides' } } },
      { label: t('footer.links.planning'), to: { name: 'planning' } },
    ],
  },
  {
    title: t('footer.columns.about'),
    links: [
      { label: t('footer.links.privacy'), to: { name: 'privacy' } },
      { label: t('footer.links.terms'), to: { name: 'terms' } },
    ],
  },
  {
    title: t('footer.columns.community'),
    links: [
      {
        label: t('footer.links.qq'),
        href: SITE_LINKS.qq,
        title: `${t('footer.links.qq')} · ${SITE_LINKS.qqGroup}`,
      },
      { label: t('footer.links.discord'), href: SITE_LINKS.discord },
    ],
  },
])
</script>

<template>
  <footer class="border-t border-default bg-elevated/20" data-testid="app-footer">
    <div class="mx-auto w-full max-w-[1440px] px-4 py-10 sm:px-6 sm:py-12">
      <div class="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.15fr)] lg:gap-12">
        <div class="max-w-sm">
          <RouterLink
            :to="{ name: 'home' }"
            class="inline-flex items-center gap-[7px] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            data-testid="footer-brand"
          >
            <img
              src="/wfnexus-mark.svg"
              alt=""
              width="44"
              height="44"
              class="size-11 shrink-0 drop-shadow-sm"
            />
            <span class="flex flex-col items-center gap-px text-center leading-none">
              <span class="text-lg leading-none font-semibold text-highlighted">{{ t('common.appName') }}</span>
              <span class="text-[11px] leading-none font-medium uppercase tracking-[0.12em] text-muted">
                {{ t('common.brandFullName') }}
              </span>
            </span>
          </RouterLink>

          <p class="mt-4 text-sm leading-6 text-muted">
            {{ t('footer.tagline') }}
          </p>

          <div
            class="mt-5 flex items-center gap-2.5"
            role="group"
            :aria-label="t('footer.socialLabel')"
          >
            <a
              :href="SITE_LINKS.qq"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex size-9 items-center justify-center rounded-lg border border-default/80 bg-default/60 text-muted transition-colors hover:border-primary/40 hover:text-primary"
              :aria-label="`${t('footer.links.qq')} · ${SITE_LINKS.qqGroup}`"
              :title="`${t('footer.links.qq')} · ${SITE_LINKS.qqGroup}`"
              data-testid="footer-social-qq"
            >
              <UIcon name="i-tabler-users" class="size-4" />
            </a>
            <a
              :href="SITE_LINKS.discord"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex size-9 items-center justify-center rounded-lg border border-default/80 bg-default/60 text-muted transition-colors hover:border-primary/40 hover:text-primary"
              aria-label="Discord"
              title="Discord"
              data-testid="footer-social-discord"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" class="size-4" aria-hidden="true">
                <path
                  d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z"
                />
              </svg>
            </a>
          </div>
        </div>

        <div
          class="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-[minmax(0,0.65fr)_minmax(0,1.25fr)_minmax(0,0.75fr)_minmax(0,0.75fr)] sm:gap-x-6"
        >
          <div v-for="column in columns" :key="column.title">
            <h3 class="text-xs font-semibold uppercase tracking-[0.14em] text-highlighted">
              {{ column.title }}
            </h3>
            <ul
              class="mt-4"
              :class="
                column.wide
                  ? 'grid gap-x-6 gap-y-2.5 sm:grid-cols-2'
                  : 'space-y-2.5'
              "
            >
              <li v-for="link in column.links" :key="link.label">
                <a
                  v-if="link.href"
                  :href="link.href"
                  :title="link.title"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex text-sm text-muted transition-colors hover:text-primary"
                >
                  {{ link.label }}
                </a>
                <RouterLink
                  v-else-if="link.to"
                  :to="link.to"
                  class="inline-flex text-sm text-muted transition-colors hover:text-primary"
                >
                  {{ link.label }}
                </RouterLink>
                <span
                  v-else
                  class="inline-flex cursor-default text-sm text-muted/60"
                  aria-disabled="true"
                  :title="t('footer.comingSoon')"
                >
                  {{ link.label }}
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div
        class="mt-10 rounded-xl border border-default/70 bg-default/60 px-4 py-3 text-xs leading-6 text-muted"
        data-testid="footer-disclaimer"
      >
        <p>{{ t('footer.disclaimer') }}</p>
      </div>

      <div
        class="mt-6 flex flex-col gap-3 border-t border-default pt-5 text-xs text-muted sm:flex-row sm:items-end sm:justify-between"
      >
        <div class="flex flex-col gap-1">
          <p data-testid="footer-copyright">
            Copyright © 2025–2027 {{ t('common.brandFullName') }}
          </p>
          <p data-testid="footer-legacy-copyright">{{ t('footer.legacyCopyright') }}</p>
        </div>
        <div
          v-if="filingRecords.icp || filingRecords.psb"
          class="flex flex-col gap-1 sm:items-end"
        >
          <a
            v-if="filingRecords.icp"
            :href="filingRecords.icp.href"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex text-xs text-muted transition-colors hover:text-primary"
            data-testid="footer-icp"
          >
            {{ t('footer.icp', { number: filingRecords.icp.number }) }}
          </a>
          <a
            v-if="filingRecords.psb"
            :href="filingRecords.psb.href"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex text-xs text-muted transition-colors hover:text-primary"
            data-testid="footer-psb"
          >
            {{ t('footer.psb', { number: filingRecords.psb.number }) }}
          </a>
        </div>
      </div>
    </div>
  </footer>
</template>
