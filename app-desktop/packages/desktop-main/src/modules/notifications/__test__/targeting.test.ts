import { describe, expect, it } from 'vitest'
import { isNotificationTargeted } from '@wfnexus/desktop-shared/notifications'

describe('notification device targeting', () => {
  it('matches only the selected desktop device', () => {
    const data = { deviceIds: ['desktop-1', 'phone-1'] }
    expect(isNotificationTargeted(data, 'desktop-1')).toBe(true)
    expect(isNotificationTargeted(data, 'web-1')).toBe(false)
    expect(isNotificationTargeted(data, null)).toBe(false)
  })

  it('keeps explicit broadcast notifications for every device', () => {
    expect(isNotificationTargeted({ deviceIds: [], broadcast: true }, null)).toBe(true)
  })

  it('rejects malformed payloads without throwing', () => {
    expect(isNotificationTargeted(null, 'desktop-1')).toBe(false)
    expect(isNotificationTargeted({ deviceIds: 'desktop-1' }, 'desktop-1')).toBe(false)
  })
})
