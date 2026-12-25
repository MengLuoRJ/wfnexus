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

  it('validates password length and character classes', () => {
    expect(validatePassword('')).toBe('required')
    expect(validatePassword('short')).toBe('too_short')
    expect(validatePassword(`A1!${'a'.repeat(126)}`)).toBe('too_long')
    expect(validatePassword('12345678!')).toBe('missing_letter')
    expect(validatePassword('Abcdefgh')).toBe('missing_digit')
    expect(validatePassword('Abcdefg1')).toBe('missing_special')
    expect(validatePassword('Tenno123!')).toBeNull()
    expect(validatePassword('Tenno123~')).toBeNull()
  })

  it('validates password confirmation', () => {
    expect(validatePasswordConfirmation('Tenno123!', '')).toBe('required')
    expect(validatePasswordConfirmation('Tenno123!', 'different')).toBe('mismatch')
    expect(validatePasswordConfirmation('Tenno123!', 'Tenno123!')).toBeNull()
  })

  it('validates display names', () => {
    expect(validateDisplayName('   ')).toBe('required')
    expect(validateDisplayName('Tenno')).toBeNull()
  })
})
