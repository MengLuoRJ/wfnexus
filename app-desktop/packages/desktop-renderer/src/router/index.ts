import { createRouter, createWebHashHistory } from 'vue-router'

declare module 'vue-router' {
  interface RouteMeta {
    titleKey?: string
  }
}

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
      meta: { titleKey: 'nav.home' },
    },
    {
      path: '/worldstate',
      name: 'worldstate',
      component: () => import('@/views/WorldStateView.vue'),
      meta: { titleKey: 'nav.worldState' },
    },
    {
      path: '/custom-panels',
      name: 'custom-panels',
      component: () => import('@/views/CustomPanelsView.vue'),
      meta: { titleKey: 'nav.customPanels' },
    },
    {
      path: '/fissures-relics',
      name: 'fissures-relics',
      component: () => import('@/views/LiveView.vue'),
      meta: { titleKey: 'nav.fissuresRelics' },
    },
    {
      path: '/live',
      redirect: (to) =>
        to.query.tab === 'fissures' || to.query.tab === 'relics'
          ? { path: '/fissures-relics', query: { ...to.query, tab: to.query.tab } }
          : { path: '/worldstate', query: to.query.tab === 'worldstate' ? {} : to.query },
    },
    {
      path: '/fissures',
      redirect: (to) => ({ path: '/fissures-relics', query: { ...to.query, tab: 'fissures' } }),
    },
    {
      path: '/relics',
      redirect: (to) => ({ path: '/fissures-relics', query: { ...to.query, tab: 'relics' } }),
    },
    {
      path: '/library',
      name: 'library',
      component: () => import('@/views/LibraryView.vue'),
      meta: { titleKey: 'nav.library' },
    },
    {
      path: '/gamedata',
      name: 'gamedata',
      component: () => import('@/views/gamedata/GamedataView.vue'),
      meta: { titleKey: 'nav.gamedata' },
    },
    {
      path: '/gamedata/:module(components|cosmetics|currencies|consumables|railjack)',
      redirect: (to) => ({ path: '/gamedata', query: { module: to.params.module } }),
    },
    {
      path: '/gamedata/:module(components|cosmetics|currencies|consumables|railjack)/:id',
      name: 'gamedata-detail',
      component: () => import('@/views/gamedata/GamedataDetailView.vue'),
      meta: { titleKey: 'nav.gamedata' },
    },
    { path: '/codex', redirect: '/library?tab=codex' },
    { path: '/items', redirect: '/library?tab=items' },
    { path: '/mods', redirect: '/library?tab=mods' },
    { path: '/resources', redirect: '/library?tab=resources' },
    { path: '/drops', redirect: '/library?tab=drops' },
    {
      path: '/planning',
      name: 'planning',
      component: () => import('@/views/PlanningView.vue'),
      meta: { titleKey: 'nav.planning' },
    },
    { path: '/todos', redirect: '/planning?tab=todos' },
    { path: '/crafting', redirect: '/planning?tab=crafting' },
    {
      path: '/riven',
      name: 'riven',
      component: () => import('@/views/RivenView.vue'),
      meta: { titleKey: 'nav.riven' },
    },
    {
      path: '/assistant',
      name: 'assistant',
      component: () => import('@/views/AssistantView.vue'),
      meta: { titleKey: 'nav.assistant' },
    },
    {
      path: '/community',
      name: 'community',
      component: () => import('@/views/CommunityView.vue'),
      meta: { titleKey: 'nav.community' },
    },
    {
      path: '/market',
      name: 'market',
      component: () => import('@/views/MarketView.vue'),
      meta: { titleKey: 'nav.market' },
    },
    {
      path: '/subscriptions',
      name: 'subscriptions',
      component: () => import('@/views/SubscriptionsView.vue'),
      meta: { titleKey: 'nav.subscriptions' },
    },
    {
      path: '/notifications',
      redirect: (to) => ({ path: '/subscriptions', query: { ...to.query, tab: 'records' } }),
    },
    {
      path: '/account',
      name: 'account',
      component: () => import('@/views/AccountView.vue'),
      meta: { titleKey: 'nav.account' },
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { titleKey: 'nav.login' },
    },
    {
      path: '/settings',
      name: 'settings',
      component: () => import('@/views/SettingsView.vue'),
      meta: { titleKey: 'nav.settings' },
    },
    {
      path: '/hud',
      name: 'hud',
      component: () => import('@/views/HudView.vue'),
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

export default router
