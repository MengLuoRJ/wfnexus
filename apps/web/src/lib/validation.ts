export function isValidEmail(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
}

export function validatePassword(value: string): 'required' | 'too_short' | null {
  if (!value) return 'required'
  if (value.length < 8) return 'too_short'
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
