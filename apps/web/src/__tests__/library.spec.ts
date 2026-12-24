import { describe, expect, it } from 'vitest'
import {
  formatHsv,
  formatRgb,
  formatSwatchHex,
  isLightColor,
  normalizeHexColor,
  renderTitleTemplate,
  rgbToHsv,
  splitTitleTemplate,
} from '@/lib/library'

describe('library helpers', () => {
  it('renders title templates with the player name placeholder', () => {
    expect(renderTitleTemplate('<NAME> Abyssal Thorn', 'Tenno')).toBe('Tenno Abyssal Thorn')
    expect(renderTitleTemplate('Along Came <NAME>', 'Tenno')).toBe('Along Came Tenno')
    expect(renderTitleTemplate('Marty <NAME> McFlea', 'Tenno')).toBe('Marty Tenno McFlea')
    expect(renderTitleTemplate('Conquera', 'Tenno')).toBe('Conquera')
  })

  it('splits title templates around the placeholder', () => {
    expect(splitTitleTemplate('<NAME> Abyssal Thorn')).toEqual({
      before: '',
      placeholder: true,
      after: ' Abyssal Thorn',
    })
    expect(splitTitleTemplate('Along Came <NAME>')).toEqual({
      before: 'Along Came ',
      placeholder: true,
      after: '',
    })
    expect(splitTitleTemplate('Conquera')).toEqual({
      before: 'Conquera',
      placeholder: false,
      after: '',
    })
  })

  it('normalizes short and long hex colors', () => {
    expect(normalizeHexColor('#f92')).toEqual({
      hex: '#FF9922',
      rgb: { r: 255, g: 153, b: 34 },
    })
    expect(normalizeHexColor('ff9e24')).toEqual({
      hex: '#FF9E24',
      rgb: { r: 255, g: 158, b: 36 },
    })
    expect(normalizeHexColor('red')).toBeNull()
    expect(normalizeHexColor('#12345')).toBeNull()
    expect(normalizeHexColor('')).toBeNull()
  })

  it('converts RGB to HSV and formats color strings', () => {
    expect(rgbToHsv({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 100, v: 100 })
    expect(rgbToHsv({ r: 0, g: 255, b: 0 })).toEqual({ h: 120, s: 100, v: 100 })
    expect(rgbToHsv({ r: 0, g: 0, b: 255 })).toEqual({ h: 240, s: 100, v: 100 })
    expect(rgbToHsv({ r: 0, g: 0, b: 0 })).toEqual({ h: 0, s: 0, v: 0 })
    expect(formatRgb({ r: 255, g: 158, b: 36 })).toBe('rgb(255, 158, 36)')
    expect(formatHsv({ h: 33, s: 86, v: 100 })).toBe('hsv(33°, 86%, 100%)')
    expect(formatSwatchHex('#ff9e24')).toBe('FF9E24')
  })

  it('detects light swatches for contrast text', () => {
    expect(isLightColor('#FFFFFF')).toBe(true)
    expect(isLightColor('#F6F4EB')).toBe(true)
    expect(isLightColor('#000000')).toBe(false)
    expect(isLightColor('#461011')).toBe(false)
    expect(isLightColor('invalid')).toBe(false)
  })
})
