export function isValidEmail(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
}

export type PasswordIssue =
  | 'required'
  | 'too_short'
  | 'too_long'
  | 'missing_letter'
  | 'missing_digit'
  | 'missing_special'

const PASSWORD_LETTER_PATTERN = /[A-Za-z]/
const PASSWORD_DIGIT_PATTERN = /[0-9]/
const PASSWORD_SPECIAL_PATTERN = /[!@#/\\*\-&~]/

export const PASSWORD_ISSUE_ERROR_KEYS: Record<PasswordIssue, string> = {
  required: 'passwordRequired',
  too_short: 'passwordTooShort',
  too_long: 'passwordTooLong',
  missing_letter: 'passwordMissingLetter',
  missing_digit: 'passwordMissingDigit',
  missing_special: 'passwordMissingSpecial',
}

export function validatePassword(value: string): PasswordIssue | null {
  if (!value) return 'required'
  if (value.length < 8) return 'too_short'
  if (value.length > 128) return 'too_long'
  if (!PASSWORD_LETTER_PATTERN.test(value)) return 'missing_letter'
  if (!PASSWORD_DIGIT_PATTERN.test(value)) return 'missing_digit'
  if (!PASSWORD_SPECIAL_PATTERN.test(value)) return 'missing_special'
  return null
}

export function validatePasswordConfirmation(
  password: string,
  confirmation: string,
): 'required' | 'mismatch' | null {
  if (!confirmation) return 'required'
  if (password !== confirmation) return 'mismatch'
  return null
}

export function validateDisplayName(value: string): 'required' | null {
  return value.trim() ? null : 'required'
}
