import type { NotificationDeviceDto } from '@/api/notifications'

export function conciseDeviceName(device: NotificationDeviceDto): string {
  if (device.browserName) {
    const majorVersion = (device.browserVersion ?? '').split('.')[0] ?? ''
    const os = device.osName && device.osName !== 'Unknown OS' ? device.osName : ''
    return [os, device.browserName, majorVersion].filter(Boolean).join(' ')
  }
  if (device.name && !device.name.includes('·')) return device.name
  const brand = device.manufacturer?.trim() ?? ''
  const model = device.model?.trim() ?? ''
  if (brand || model) {
    if (brand && model.toLowerCase().startsWith(brand.toLowerCase())) return model
    return [brand, model].filter(Boolean).join(' ')
  }
  if (device.name) return device.name.split('·')[0]!.trim()
  return device.platform === 'ios' ? 'Apple' : device.platform === 'web' ? '浏览器' : '设备'
}
