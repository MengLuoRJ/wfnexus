import { createRouter, createWebHistory } from 'vue-router'
import { sessionQueryOptions } from '@/api/auth'
import { queryClient } from '@/lib/query'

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
      name: 'items',
      component: () => import('@/views/ItemsView.vue'),
    },
    {
      path: '/mods',
      name: 'mods',
      component: () => import('@/views/ModsView.vue'),
    },
    {
      path: '/riven',
      name: 'riven',
      component: () => import('@/views/RivenView.vue'),
    },
    {
      path: '/resources',
      name: 'resources',
      component: () => import('@/views/ResourcesView.vue'),
    },
    {
      path: '/codex',
      redirect: { name: 'codex-enemies' },
    },
    {
      path: '/codex/enemies',
      name: 'codex-enemies',
      component: () => import('@/views/CodexView.vue'),
      props: { category: 'enemies' },
    },
    {
      path: '/codex/fish',
      name: 'codex-fish',
      component: () => import('@/views/CodexView.vue'),
      props: { category: 'fish' },
    },
    {
      path: '/codex/conservation',
      name: 'codex-conservation',
      component: () => import('@/views/CodexView.vue'),
      props: { category: 'conservation' },
    },
    {
      path: '/codex/objects',
      name: 'codex-objects',
      component: () => import('@/views/CodexView.vue'),
      props: { category: 'objects' },
    },
    {
      path: '/codex/lore',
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
      path: '/drops',
      name: 'drops',
      component: () => import('@/views/DropsView.vue'),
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
      path: '/settings',
      redirect: { name: 'account-settings' },
    },
    {
      path: '/settings/account',
      name: 'account-settings',
      component: () => import('@/views/SettingsAccountView.vue'),
      meta: { requiresAuth: true },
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

  if (to.meta.requiresAuth && !session) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  if (session && typeof to.name === 'string' && guestOnlyRoutes.has(to.name)) {
    return { name: 'account-settings' }
  }

  return true
})

export default router
