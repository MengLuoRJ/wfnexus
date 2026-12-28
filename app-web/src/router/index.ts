import { createRouter, createWebHistory } from 'vue-router'
import { sessionQueryOptions } from '@/api/auth'
import { fetchMe } from '@/api/me'
import { queryClient } from '@/lib/query'
import { isOfflineSessionMode } from '@/lib/offline/session'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
  }
}

const guestOnlyRoutes = new Set(['login', 'register', 'forgot-password'])

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
    },
    {
      path: '/worldstate',
      name: 'world-state',
      component: () => import('@/views/WorldStateView.vue'),
    },
    {
      path: '/offline-cache',
      name: 'offline-cache',
      component: () => import('@/views/OfflineCacheView.vue'),
    },
    {
      path: '/fissures',
      name: 'fissures',
      component: () => import('@/views/FissuresView.vue'),
    },
    {
      path: '/relics',
      name: 'relics',
      component: () => import('@/views/RelicsView.vue'),
    },
    {
      path: '/items',
      redirect: (to) => {
        const { item, ...rest } = to.query
        if (typeof item === 'string' && item) {
          return { name: 'codex-item-detail', params: { id: item } }
        }
        return { name: 'codex-items', query: { ...rest, kind: 'item' } }
      },
    },
    {
      path: '/mods',
      redirect: (to) => {
        const { mod, ...rest } = to.query
        if (typeof mod === 'string' && mod) {
          return { name: 'codex-mod-detail', params: { id: mod } }
        }
        return { name: 'codex-mods', query: rest }
      },
    },
    {
      path: '/riven',
      name: 'riven',
      component: () => import('@/views/RivenView.vue'),
    },
    {
      path: '/invigorations',
      name: 'invigoration',
      component: () => import('@/views/InvigorationView.vue'),
    },
    {
      path: '/resources',
      redirect: (to) => {
        const { resource, ...rest } = to.query
        if (typeof resource === 'string' && resource) {
          return { name: 'codex-resource-detail', params: { id: resource } }
        }
        return { name: 'codex-items', query: { ...rest, kind: 'resource' } }
      },
    },
    {
      path: '/drops',
      redirect: (to) => {
        const { q, page, ...rest } = to.query
        const query: Record<string, string> = { tab: 'drops' }
        for (const [key, value] of Object.entries(rest)) {
          if (typeof value === 'string' && value) query[key] = value
        }
        if (typeof q === 'string' && q) query.dropQ = q
        if (typeof page === 'string' && page) query.dropPage = page
        return { name: 'codex-items', query }
      },
    },
    {
      path: '/codex',
      name: 'codex-home',
      component: () => import('@/views/CodexHomeView.vue'),
    },
    {
      path: '/codex/arsenal',
      name: 'codex-arsenal',
      component: () => import('@/views/CodexItemsView.vue'),
      props: { group: 'arsenal' },
    },
    {
      path: '/codex/items',
      name: 'codex-items',
      component: () => import('@/views/CodexItemsView.vue'),
      props: { group: 'items-resources' },
    },
    {
      path: '/codex/items/item/:id',
      name: 'codex-item-detail',
      component: () => import('@/views/CodexItemDetailView.vue'),
      props: { kind: 'item' },
    },
    {
      path: '/codex/items/resource/:id',
      name: 'codex-resource-detail',
      component: () => import('@/views/CodexItemDetailView.vue'),
      props: { kind: 'resource' },
    },
    {
      path: '/codex/mods',
      name: 'codex-mods',
      component: () => import('@/views/CodexModsView.vue'),
    },
    {
      path: '/codex/mods/:id',
      name: 'codex-mod-detail',
      component: () => import('@/views/CodexModDetailView.vue'),
    },
    {
      path: '/codex/compendium',
      name: 'codex-compendium',
      redirect: { name: 'codex-enemies' },
    },
    {
      path: '/codex/compendium/enemies',
      name: 'codex-enemies',
      component: () => import('@/views/CodexView.vue'),
      props: { category: 'enemies' },
    },
    {
      path: '/codex/compendium/fish',
      name: 'codex-fish',
      component: () => import('@/views/CodexView.vue'),
      props: { category: 'fish' },
    },
    {
      path: '/codex/compendium/conservation',
      name: 'codex-conservation',
      component: () => import('@/views/CodexView.vue'),
      props: { category: 'conservation' },
    },
    {
      path: '/codex/compendium/objects',
      name: 'codex-objects',
      component: () => import('@/views/CodexView.vue'),
      props: { category: 'objects' },
    },
    {
      path: '/codex/compendium/lore',
      name: 'codex-lore',
      component: () => import('@/views/CodexView.vue'),
      props: { category: 'lore' },
    },
    {
      path: '/codex/quests',
      name: 'codex-quests',
      component: () => import('@/views/CodexView.vue'),
      props: { category: 'quests' },
    },
    {
      path: '/codex/compendium/quests',
      redirect: { name: 'codex-quests' },
    },
    {
      path: '/codex/glyphs',
      name: 'codex-glyphs',
      component: () => import('@/views/CodexGlyphsView.vue'),
    },
    {
      path: '/codex/palettes',
      name: 'codex-palettes',
      component: () => import('@/views/CodexPalettesView.vue'),
    },
    {
      path: '/codex/titles',
      name: 'codex-titles',
      component: () => import('@/views/CodexTitlesView.vue'),
    },
    { path: '/codex/enemies', redirect: { name: 'codex-enemies' } },
    { path: '/codex/fish', redirect: { name: 'codex-fish' } },
    { path: '/codex/conservation', redirect: { name: 'codex-conservation' } },
    { path: '/codex/objects', redirect: { name: 'codex-objects' } },
    { path: '/codex/lore', redirect: { name: 'codex-lore' } },
    {
      path: '/gamedata',
      name: 'gamedata-home',
      component: () => import('@/views/GamedataView.vue'),
    },
    {
      path: '/gamedata/:module/:id',
      name: 'gamedata-detail',
      component: () => import('@/views/GamedataDetailView.vue'),
    },
    {
      path: '/planning',
      name: 'planning',
      component: () => import('@/views/PlanningView.vue'),
    },
    {
      path: '/todos',
      redirect: (to) => ({ name: 'planning', query: { ...to.query, tab: 'todos' } }),
    },
    {
      path: '/crafting',
      redirect: (to) => ({ name: 'planning', query: { ...to.query, tab: 'plan' } }),
    },
    {
      path: '/community',
      name: 'community',
      component: () => import('@/views/CommunityView.vue'),
    },
    {
      path: '/community/builds/new',
      name: 'community-build-new',
      component: () => import('@/views/BuildEditorView.vue'),
    },
    {
      path: '/community/builds/:id/edit',
      name: 'community-build-edit',
      component: () => import('@/views/BuildEditorView.vue'),
    },
    {
      path: '/community/builds/:id',
      name: 'community-build-detail',
      component: () => import('@/views/BuildDetailView.vue'),
    },
    {
      path: '/community/guides/new',
      name: 'community-guide-new',
      component: () => import('@/views/GuideEditorView.vue'),
    },
    {
      path: '/community/guides/:id/edit',
      name: 'community-guide-edit',
      component: () => import('@/views/GuideEditorView.vue'),
    },
    {
      path: '/community/guides/:id',
      name: 'community-guide-detail',
      component: () => import('@/views/GuideDetailView.vue'),
    },
    {
      path: '/market',
      name: 'market-home',
      component: () => import('@/views/MarketHomeView.vue'),
    },
    {
      path: '/market/items/:slug',
      name: 'market-item',
      component: () => import('@/views/MarketItemView.vue'),
    },
    {
      path: '/market/players/:userId',
      name: 'market-player',
      component: () => import('@/views/MarketPlayerView.vue'),
    },
    {
      path: '/market/me',
      name: 'market-me',
      component: () => import('@/views/MarketMeView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
    },
    {
      path: '/register',
      name: 'register',
      component: () => import('@/views/LoginView.vue'),
    },
    {
      path: '/forgot-password',
      name: 'forgot-password',
      component: () => import('@/views/ForgotPasswordView.vue'),
    },
    {
      path: '/reset-password',
      name: 'reset-password',
      component: () => import('@/views/ResetPasswordView.vue'),
    },
    {
      path: '/notifications',
      redirect: (to) => ({
        name: 'subscriptions',
        query: { ...to.query, tab: 'notifications' },
      }),
    },
    {
      path: '/subscriptions',
      name: 'subscriptions',
      component: () => import('@/views/SubscriptionsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/account',
      name: 'account',
      component: () => import('@/views/SettingsAccountView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/account/deleting',
      name: 'account-deletion-pending',
      component: () => import('@/views/AccountDeletionPendingView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/admin',
      name: 'admin-center',
      component: () => import('@/views/AdminCenterView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/admin/analytics',
      redirect: { name: 'admin-center' },
    },
    {
      path: '/privacy',
      name: 'privacy',
      component: () => import('@/views/LegalDocumentView.vue'),
      props: { slug: 'privacy' },
    },
    {
      path: '/terms',
      name: 'terms',
      component: () => import('@/views/LegalDocumentView.vue'),
      props: { slug: 'terms' },
    },
    {
      path: '/settings',
      redirect: { name: 'account' },
    },
    {
      path: '/settings/account',
      redirect: { name: 'account' },
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: { name: 'home' },
    },
  ],
})

router.beforeEach(async (to) => {
  let session = null
  try {
    session = await queryClient.ensureQueryData(sessionQueryOptions)
  } catch {
    session = null
  }

  if (to.name === 'admin-center' && isOfflineSessionMode()) {
    return { name: 'home' }
  }

  if (to.meta.requiresAuth && !session) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  if (session) {
    let me = null
    try {
      me = await queryClient.ensureQueryData({
        queryKey: ['me'],
        queryFn: fetchMe,
        staleTime: 10_000,
      })
    } catch {
      me = null
    }
    const pendingDeletion = Boolean(me?.deletion?.pending)
    if (pendingDeletion && to.name !== 'account-deletion-pending') {
      return { name: 'account-deletion-pending' }
    }
    if (!pendingDeletion && to.name === 'account-deletion-pending') {
      return { name: 'account' }
    }
  }

  if (session && typeof to.name === 'string' && guestOnlyRoutes.has(to.name)) {
    return { name: 'account' }
  }

  return true
})

export default router
