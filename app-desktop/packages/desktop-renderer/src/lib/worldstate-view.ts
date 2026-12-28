import type { Cycle, WorldStateLang } from '@/api/worldstate'

export const CYCLE_KEYS = ['earth', 'cetus', 'vallis', 'cambion', 'zariman', 'duviri'] as const
export type CycleKey = (typeof CYCLE_KEYS)[number]

export const BOUNTY_HUB_ORDER = [
  'cetus',
  'solaris',
  'entrati',
  'zariman',
  'entratiLab',
  'hex',
  'fornaxCasino',
  'fornaxDocks',
  'fornaxJunkyard',
] as const

export function localeTag(lang: WorldStateLang): string {
  return lang === 'en' ? 'en-US' : 'zh-CN'
}

export function cycleImage(key: CycleKey): string {
  return `/worldstate/cycles/${key}.webp`
}

export const CYCLE_ACCENTS: Record<string, { color: string; icon?: string; image?: string }> = {
  day: { color: '#f6b64a', icon: 'i-tabler-sun' },
  night: { color: '#8da9ff', icon: 'i-tabler-moon' },
  warm: { color: '#ff9b54', icon: 'i-tabler-flame' },
  cold: { color: '#6fd3f2', icon: 'i-tabler-snowflake' },
  fass: { color: '#c39bff', image: '/worldstate/cycles/fass.webp' },
  vome: { color: '#6ddc9c', image: '/worldstate/cycles/vome.webp' },
  corpus: { color: '#5fa8ff', image: '/worldstate/cycles/corpus.webp' },
  grineer: { color: '#e26d6d', image: '/worldstate/cycles/grineer.webp' },
  sorrow: { color: '#a6b0d0' },
  fear: { color: '#b28cff' },
  joy: { color: '#f6c85f' },
  anger: { color: '#f07a5f' },
  envy: { color: '#6bd6a8' },
}

export function cycleAccent(state: string): { color: string; icon?: string; image?: string } {
  return CYCLE_ACCENTS[state] ?? { color: '#a1a1aa' }
}

export function cycleProgress(cycle: Cycle, serverNow: number): number {
  const start = Date.parse(cycle.activation)
  const end = Date.parse(cycle.expiry)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0
  return Math.min(100, Math.max(0, Math.round(((serverNow - start) / (end - start)) * 100)))
}

export function matchFaction(...values: (string | null | undefined)[]): string | null {
  const text = values.filter(Boolean).join(' ').toLowerCase()
  if (/crossfire|双方/.test(text)) return 'crossfire'
  if (/grineer|克隆尼/.test(text)) return 'grineer'
  if (/corpus|科普斯/.test(text)) return 'corpus'
  if (/infestation|infested|感染体|异变体/.test(text)) return 'infested'
  if (/narmer|合一众/.test(text)) return 'narmer'
  if (/corrupted|堕落者/.test(text)) return 'corrupted'
  if (/orokin|奥罗金/.test(text)) return 'orokin'
  if (/murmur|低语|man in the wall|墙中人/.test(text)) return 'murmur'
  if (/scaldra|炽蛇军/.test(text)) return 'scaldra'
  if (/techrot|科腐者/.test(text)) return 'techrot'
  if (/forax|fornax|终绽|熔城/.test(text)) return 'forax'
  if (/sentient|tau|灵煞/.test(text)) return 'sentient'
  return null
}

export function factionIcon(...values: (string | null | undefined)[]): string {
  return `/worldstate/factions/${matchFaction(...values) ?? 'unknown'}.webp`
}

export function syndicateIcon(...values: (string | null | undefined)[]): string {
  const text = values.filter(Boolean).join(' ').toLowerCase()
  const match = (() => {
    if (/arbiters of hexis|hexis|均衡仲裁者/.test(text)) return 'arbiters'
    if (/cephalon suda|suda|中枢苏达/.test(text)) return 'suda'
    if (/new loka|loka|新世间/.test(text)) return 'loka'
    if (/perrin sequence|perrin|佩兰数列/.test(text)) return 'perrin'
    if (/red veil|veil|血色面纱/.test(text)) return 'veil'
    if (/steel meridian|meridian|钢铁防线/.test(text)) return 'meridian'
    return 'neutral'
  })()
  return `/worldstate/syndicates/${match}.webp`
}

export function archimedeaFactions(missions: { faction: string; factionKey: string }[]) {
  const seen = new Map<string, { faction: string; factionKey: string }>()
  for (const mission of missions) {
    const key = mission.factionKey || mission.faction
    if (key && !seen.has(key))
      seen.set(key, { faction: mission.faction, factionKey: mission.factionKey })
  }
  return [...seen.values()]
}

export function cleanGameText(text: string | null | undefined): string {
  if (!text) return ''
  return text
    .replace(/\|?[A-Z_]+\|/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export function prettyKey(raw: string): string {
  return raw
    .replace(/^NC_/, '')
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
}

export function titleCaseKey(raw: string): string {
  return prettyKey(raw)
    .split(' ')
    .map((word) => (word ? word[0]!.toUpperCase() + word.slice(1).toLowerCase() : word))
    .join(' ')
}

export function descendiaItemLabel(key: string, fallback: string): string {
  if (fallback?.trim()) return fallback.trim()
  const segment = key.split('/').filter(Boolean).at(-1) ?? ''
  const label = prettyKey(segment || fallback)
    .replace(/\bCo H\s*/gi, '')
    .trim()
  return label || fallback
}

export function descendiaChallengeLabel(challenge: {
  challenge: string
  challengeKey: string
}): string {
  return challenge.challenge?.trim() || prettyKey(challenge.challengeKey)
}

export function formatLocalDateTime(iso: string | null | undefined, lang: WorldStateLang): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat(localeTag(lang), {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export function formatFullDateTime(iso: string | null | undefined, lang: WorldStateLang): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat(localeTag(lang), {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date)
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function formatUtcClock(ms: number): string {
  const date = new Date(ms)
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())} UTC`
}

export function formatUtcDateTime(iso: string | null | undefined, nowMs: number): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const currentYear = new Date(nowMs).getUTCFullYear()
  const datePart =
    date.getUTCFullYear() === currentYear
      ? `${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
      : `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
  return `${datePart} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())} UTC`
}

const ARCHIMEDEA_ZH_FALLBACK: Record<string, { name: string; description: string }> = {
  RangeDebuff: {
    name: '范围削弱',
    description: '技能范围降低（具体数值以游戏内为准）。',
  },
  AntiGuard: {
    name: '削弱的守护',
    description: '战甲与同伴获得的超宏防护降低 75%。',
  },
  Knifestep: {
    name: '刃足综合征',
    description: '移动时损失 2 点生命值；跳跃会暂停该效果。',
  },
  DecayingFlesh: {
    name: '永久创伤',
    description: '每次受到生命值伤害时，最大生命值都会降低。',
  },
  HarshWords: {
    name: '倒刺雕文',
    description: '收集每个雕文时都会受到少量伤害。',
  },
  EximusGrenadiers: {
    name: '卓越者安瓿',
    description: '卓越者单位总是掉落安瓿。',
  },
  InfiniteTide: {
    name: '无尽潮汐',
    description: '碎潮从未停止攻击。',
  },
  CompetitionSpillover: {
    name: '竞争连锁',
    description: '来自 Amir 与 Aoi 的“对决”模式中的随机负面惩罚将全程生效。',
  },
  DoubleTroubleLegacyte: {
    name: '有丝分裂',
    description: '每轮生成两个传承体，成功所需的捕获数量翻倍。',
  },
  FactionSwarm_Scaldra: {
    name: '炽蛇军速攻',
    description: '所有敌人替换为炽蛇军，且移动速度大幅提升。',
  },
}

export function localizeArchimedeaText(
  key: string,
  fallback: { name: string; description: string },
  lang: WorldStateLang,
): { name: string; description: string } {
  if (lang !== 'zh-CN') return fallback
  const override = ARCHIMEDEA_ZH_FALLBACK[key]
  if (!override) return fallback
  const hasLatinName = /[A-Za-z]/.test(fallback.name)
  const hasLatinDescription = /[A-Za-z]/.test(fallback.description)
  return {
    name: hasLatinName ? override.name : fallback.name,
    description: hasLatinDescription ? override.description : fallback.description,
  }
}
