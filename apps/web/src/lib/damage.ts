const DAMAGE_ICON_BASE = '/codex/damage'

const DAMAGE_ICONS: Record<string, string> = {
  impact: 'impact.png',
  puncture: 'puncture.png',
  slash: 'slash.png',
  heat: 'heat.png',
  cold: 'cold.png',
  electricity: 'electricity.png',
  toxin: 'toxin.png',
  blast: 'blast.png',
  radiation: 'radiation.png',
  gas: 'gas.png',
  magnetic: 'magnetic.png',
  viral: 'viral.png',
  corrosive: 'corrosive.png',
  true: 'true.png',
  void: 'void.png',
  tau: 'tau.png',
}

const DAMAGE_COLORS: Record<string, string> = {
  impact: '#c9cbd4',
  puncture: '#d9a441',
  slash: '#e05252',
  heat: '#ff7a3c',
  cold: '#5bb9ff',
  electricity: '#a47bff',
  toxin: '#7bd84b',
  blast: '#ff6b4a',
  radiation: '#f5d547',
  gas: '#81d96b',
  magnetic: '#b56bff',
  viral: '#84dc55',
  corrosive: '#9be24f',
  true: '#e6e6e6',
  void: '#d373ff',
  tau: '#ffb35c',
}

export function damageIconUrl(key: string | null | undefined): string | null {
  if (!key) return null
  const file = DAMAGE_ICONS[key.toLowerCase()]
  return file ? `${DAMAGE_ICON_BASE}/${file}` : null
}

export function damageIconColor(key: string | null | undefined): string {
  if (!key) return '#d4d4d8'
  return DAMAGE_COLORS[key.toLowerCase()] ?? '#d4d4d8'
}

const DAMAGE_ALIASES: Record<string, string> = {
  poison: 'toxin',
  sentient: 'tau',
  finisher: 'true',
}

export function normalizeDamageKey(key: string | null | undefined): string | null {
  if (!key) return null
  const normalized = key.trim().toLowerCase()
  return DAMAGE_ALIASES[normalized] ?? normalized
}
