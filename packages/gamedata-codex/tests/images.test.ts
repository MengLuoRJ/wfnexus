import { describe, expect, it } from 'vitest'
import {
  ImageResolver,
  OFFICIAL_ASSET_BASE,
  officialAssetUrl,
  remapWfcdImageName,
  wfcdImageUrl,
} from '../src/merge/images.js'

describe('image resolution', () => {
  it('prefers official ExportManifest icon urls', () => {
    const resolver = new ImageResolver(
      new Map([['/Lotus/Weapons/Tenno/Rifle/BratonPrime', '/Lotus/Interface/Icons/StoreIcons/BratonPrime.png!00_hash']]),
    )
    expect(resolver.resolve('/Lotus/Weapons/Tenno/Rifle/BratonPrime', 'BratonPrime.png')).toEqual({
      url: `${OFFICIAL_ASSET_BASE}/Lotus/Interface/Icons/StoreIcons/BratonPrime.png!00_hash`,
      source: 'official',
    })
  })

  it('falls back to WFCD CDN and applies the remap table', () => {
    const resolver = new ImageResolver(new Map())
    expect(resolver.resolve('/Lotus/Weapons/Test', 'AmphisMelee.png')).toEqual({
      url: `${wfcdImageUrl('AmphisMelee.png')}`,
      source: 'wfcd',
    })
    expect(remapWfcdImageName('AmphisMelee.png')).toBe('Amphis.png')
    expect(remapWfcdImageName('Ash.png')).toBe('Ash.png')
    expect(remapWfcdImageName('  ')).toBeNull()
  })

  it('returns null when no image is available', () => {
    const resolver = new ImageResolver(new Map())
    expect(resolver.resolve('/Lotus/Missing', null)).toEqual({ url: null, source: null })
    expect(officialAssetUrl('/Lotus/a.png!00_x')).toBe(`${OFFICIAL_ASSET_BASE}/Lotus/a.png!00_x`)
  })
})
