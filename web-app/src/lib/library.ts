export const TITLE_PLAYER_PLACEHOLDER = '<NAME>'

export interface RgbColor {
  r: number
  g: number
  b: number
}

export interface HsvColor {
  h: number
  s: number
  v: number
}

export function renderTitleTemplate(template: string, playerName: string): string {
  return template.replaceAll(TITLE_PLAYER_PLACEHOLDER, playerName)
}

export function splitTitleTemplate(template: string): {
  before: string
  placeholder: boolean
  after: string
} {
  const index = template.indexOf(TITLE_PLAYER_PLACEHOLDER)
  if (index < 0) return { before: template, placeholder: false, after: '' }
  return {
    before: template.slice(0, index),
    placeholder: true,
    after: template.slice(index + TITLE_PLAYER_PLACEHOLDER.length),
  }
}

export function normalizeHexColor(input: string): { hex: string; rgb: RgbColor } | null {
  const raw = input.trim().replace(/^#/, '')
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(raw)) return null
  const expanded =
    raw.length === 3
      ? raw
          .split('')
          .map((char) => char + char)
          .join('')
      : raw
  const value = expanded.toUpperCase()
  return {
    hex: `#${value}`,
    rgb: {
      r: Number.parseInt(value.slice(0, 2), 16),
      g: Number.parseInt(value.slice(2, 4), 16),
      b: Number.parseInt(value.slice(4, 6), 16),
    },
  }
}

export function rgbToHsv(rgb: RgbColor): HsvColor {
  const r = rgb.r / 255
  const g = rgb.g / 255
  const b = rgb.b / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  let h = 0
  if (delta !== 0) {
    if (max === r) h = ((g - b) / delta) % 6
    else if (max === g) h = (b - r) / delta + 2
    else h = (r - g) / delta + 4
    h *= 60
    if (h < 0) h += 360
  }
  const s = max === 0 ? 0 : delta / max
  return {
    h: Math.round(h),
    s: Math.round(s * 100),
    v: Math.round(max * 100),
  }
}

export function formatRgb(rgb: RgbColor): string {
  return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`
}

export function formatHsv(hsv: HsvColor): string {
  return `hsv(${hsv.h}°, ${hsv.s}%, ${hsv.v}%)`
}

export function isLightColor(hex: string): boolean {
  const normalized = normalizeHexColor(hex)
  if (!normalized) return false
  const { r, g, b } = normalized.rgb
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.62
}

export function formatSwatchHex(hex: string): string {
  return hex.replace(/^#/, '').toUpperCase()
}
