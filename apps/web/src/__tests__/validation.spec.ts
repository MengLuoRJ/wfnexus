import { describe, expect, it } from 'vitest'
import {
  isValidEmail,
  validateDisplayName,
  validatePassword,
  validatePasswordConfirmation,
} from '@/lib/validation'

describe('validation helpers', () => {
  it('validates email addresses', () => {
    expect(isValidEmail('player@example.com')).toBe(true)
    expect(isValidEmail('  player@example.com  ')).toBe(true)
    expect(isValidEmail('')).toBe(false)
    expect(isValidEmail('not-an-email')).toBe(false)
    expect(isValidEmail('player@')).toBe(false)
  })

  it('validates password length', () => {
    expect(validatePassword('')).toBe('required')
    expect(validatePassword('short')).toBe('too_short')
    expect(validatePassword('longenough')).toBeNull()
  })

  it('validates password confirmation', () => {
    expect(validatePasswordConfirmation('longenough', '')).toBe('required')
    expect(validatePasswordConfirmation('longenough', 'different')).toBe('mismatch')
    expect(validatePasswordConfirmation('longenough', 'longenough')).toBeNull()
  })

  it('validates display names', () => {
    expect(validateDisplayName('   ')).toBe('required')
    expect(validateDisplayName('Tenno')).toBeNull()
  })
})
