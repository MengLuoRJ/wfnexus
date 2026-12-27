import { WFCD_IMAGE_BASE } from '../config.js'
import type { ImageResolution, ImageSource } from '../types.js'

export const OFFICIAL_ASSET_BASE = 'https://content.warframe.com/PublicExport'

/**
 * Known cases where a WFCD data/img file name differs from the official icon
 * basename, or where WFCD has a stable alternative. Keys are normalized lower-case
 * image names (including extension); values are replacement file names.
 */
export const WFCD_IMAGE_REMAP: Record<string, string> = {
  'amphismelee.png': 'Amphis.png',
}

export function remapWfcdImageName(imageName: string | null | undefined): string | null {
  if (!imageName || typeof imageName !== 'string') return null
  const trimmed = imageName.trim()
  if (!trimmed) return null
  return WFCD_IMAGE_REMAP[trimmed.toLowerCase()] ?? trimmed
}

export function officialAssetUrl(textureLocation: string): string {
  return `${OFFICIAL_ASSET_BASE}${textureLocation}`
}

export function wfcdImageUrl(imageName: string | null | undefined): string | null {
  const mapped = remapWfcdImageName(imageName)
  if (!mapped) return null
  return `${WFCD_IMAGE_BASE}${encodeURIComponent(mapped)}`
}

export class ImageResolver {
  constructor(
    private readonly manifest: Map<string, string>,
    private readonly options: { preferOfficial?: boolean } = {},
  ) {}

  resolve(uniqueName: string, wfcdImageName?: string | null): ImageResolution {
    const preferOfficial = this.options.preferOfficial ?? true
    const textureLocation = preferOfficial
      ? (this.manifest.get(uniqueName) ??
        (uniqueName.startsWith('/Lotus/StoreItems/')
          ? this.manifest.get(uniqueName.replace('/Lotus/StoreItems/', '/Lotus/'))
          : undefined))
      : undefined
    if (textureLocation) {
      return { url: officialAssetUrl(textureLocation), source: 'official' }
    }
    const wfcdUrl = wfcdImageUrl(wfcdImageName)
    if (wfcdUrl) return { url: wfcdUrl, source: 'wfcd' }
    return { url: null, source: null }
  }

  resolveUrl(url: string | null | undefined): { url: string | null; source: ImageSource } {
    if (!url) return { url: null, source: null }
    return { url, source: 'official' }
  }
}
