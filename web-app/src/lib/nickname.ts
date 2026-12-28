export const NICKNAME_MIN_LENGTH = 6
export const NICKNAME_MAX_LENGTH = 16

const NICKNAME_PATTERN = /^[\p{Script=Han}A-Za-z0-9_-]+$/u
const EDGE_PATTERN = /^[-_]|[-_]$/

export type NicknameIssue =
  | 'too_short'
  | 'too_long'
  | 'invalid_chars'
  | 'invalid_edge'

export const NICKNAME_ISSUE_KEYS: Record<NicknameIssue, string> = {
  too_short: 'settings.nicknameErrors.tooShort',
  too_long: 'settings.nicknameErrors.tooLong',
  invalid_chars: 'settings.nicknameErrors.invalidChars',
  invalid_edge: 'settings.nicknameErrors.invalidEdge',
}

export function normalizeNickname(value: string): string {
  return value.trim()
}

export function nicknameLength(value: string): number {
  return Array.from(value).length
}

export function getNicknameIssue(raw: string): NicknameIssue | null {
  const value = normalizeNickname(raw)
  const length = nicknameLength(value)
  if (length < NICKNAME_MIN_LENGTH) return 'too_short'
  if (length > NICKNAME_MAX_LENGTH) return 'too_long'
  if (!NICKNAME_PATTERN.test(value)) return 'invalid_chars'
  if (EDGE_PATTERN.test(value)) return 'invalid_edge'
  return null
}

export function isValidNickname(raw: string): boolean {
  return getNicknameIssue(raw) === null
}
