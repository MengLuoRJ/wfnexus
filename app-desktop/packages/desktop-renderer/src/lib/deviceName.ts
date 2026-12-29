import type { NotificationDeviceDto } from '@/api/notifications'
export function conciseDeviceName(device: NotificationDeviceDto, lang: 'zh' | 'en' = 'zh'): string {
  let base = device.name?.trim() ?? ''
  if (device.browserName) {
    const majorVersion = (device.browserVersion ?? '').split('.')[0] ?? ''
    const os = device.osName && device.osName !== 'Unknown OS' ? device.osName : ''
    base = [os, device.browserName, majorVersion].filter(Boolean).join(' ') || base
  } else if (base.includes('·')) {
    base = base.split('·')[0]!.trim()
  }
  if (!base) {
    const brand = device.manufacturer?.trim() ?? ''
    const model = device.model?.trim() ?? ''
    if (brand && model.toLowerCase().startsWith(brand.toLowerCase())) base = model
    else base = [brand, model].filter(Boolean).join(' ')
  }
  if (!base) {
    base =
      device.platform === 'ios'
        ? 'Apple'
        : device.platform === 'web'
          ? lang === 'en'
            ? 'Browser'
            : '浏览器'
          : lang === 'en'
            ? 'Device'
            : '设备'
  }
  let suffix = ''
  if (device.platform === 'harmony' || device.channel === 'huawei-harmony') {
    suffix = ''
  } else if (device.platform === 'ios' || device.channel === 'apns') {
    suffix = 'APN'
  } else if (device.platform === 'android') {
    if (device.channel === 'huawei') suffix = lang === 'en' ? 'Huawei' : '华为'
    else if (device.channel === 'fcm') suffix = 'FCM'
    else if (device.channel === 'local') suffix = lang === 'en' ? 'Local' : '本地'
  } else if (device.platform === 'web') {
    if (device.channel === 'webpush') suffix = 'Web Push'
    else if (device.channel === 'web') suffix = lang === 'en' ? 'Web' : '网页'
  }
  return suffix ? `${base} (${suffix})` : base
}
