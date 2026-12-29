export function isNotificationTargeted(data: unknown, deviceId: string | null): boolean {
  if (!data || typeof data !== 'object') return false
  const record = data as { broadcast?: unknown; deviceIds?: unknown }
  if (record.broadcast === true) return true
  if (!deviceId || !Array.isArray(record.deviceIds)) return false
  return record.deviceIds.includes(deviceId)
}
