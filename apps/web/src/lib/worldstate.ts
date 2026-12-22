export interface DurationUnits {
  d: string
  h: string
  m: string
  s: string
}

export function formatDuration(remainingMs: number, units: DurationUnits): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000))
  const days = Math.floor(totalSeconds / 86_400)
  const hours = Math.floor((totalSeconds % 86_400) / 3_600)
  const minutes = Math.floor((totalSeconds % 3_600) / 60)
  const seconds = totalSeconds % 60

  if (days > 0) return `${days}${units.d} ${hours}${units.h}`
  if (hours > 0) return `${hours}${units.h} ${minutes}${units.m}`
  if (minutes > 0) return `${minutes}${units.m} ${seconds}${units.s}`
  return `${seconds}${units.s}`
}

export function computeClockOffset(serverTimeIso: string, clientNowMs: number): number {
  const serverMs = Date.parse(serverTimeIso)
  if (!Number.isFinite(serverMs)) return 0
  return serverMs - clientNowMs
}

export function remainingMs(targetIso: string | null | undefined, serverNowMs: number): number | null {
  if (!targetIso) return null
  const targetMs = Date.parse(targetIso)
  if (!Number.isFinite(targetMs)) return null
  return targetMs - serverNowMs
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, Math.round(value)))
}
