import { describe, expect, it } from 'vitest'
import { validateLibrarySnapshots } from '../src/validate.js'
import type { LibrarySnapshots } from '../src/types.js'

function colors() {
  return Array.from({ length: 90 }, (_, index) => ({
    hex: '#000000',
    x: index % 5,
    y: Math.floor(index / 5),
  }))
}

function fixture(): LibrarySnapshots {
  return {
    glyphs: {
      schemaVersion: 2,
      dataVersion: 'test',
      dataGeneratedAt: '2026-12-26T00:00:00.000Z',
      sources: [],
      imageBaseUrl: '',
      groups: [{ key: 'other', en: 'Other', zh: '其他' }],
      entries: [
        {
          id: 'glyph-test-00000001',
          uniqueName: '/Lotus/AvatarImages/Other/Test',
          nameEn: 'Test Glyph',
          nameZh: '测试浮印',
          nameCn: '测试浮印',
          descriptionEn: '',
          descriptionZh: '',
          descriptionCn: '',
          group: 'other',
          imageName: 'Test.png',
          tradable: true,
          secret: false,
          excludedFromCodex: false,
        },
      ],
    },
    palettes: {
      schemaVersion: 2,
      dataVersion: 'test',
      dataGeneratedAt: '2026-12-26T00:00:00.000Z',
      sources: [],
      palettes: [
        {
          id: 'palette-test-00000001',
          nameEn: 'Test Palette',
          nameZh: '测试调色板',
          nameCn: '测试调色板',
          descriptionEn: '',
          descriptionZh: '',
          descriptionCn: '',
          acquisitionEn: '',
          acquisitionZh: '',
          acquisitionCn: '',
          colors: colors(),
        },
      ],
    },
    titles: {
      schemaVersion: 2,
      dataVersion: 'test',
      dataGeneratedAt: '2026-12-26T00:00:00.000Z',
      sources: [],
      tags: [{ key: 'Prime', en: 'Prime', zh: 'Prime', count: 1 }],
      entries: [
        {
          id: 'title-test-00000001',
          uniqueName: '/Lotus/Types/StoreItems/Titles/TestTitle',
          nameEn: 'Test Title',
          nameZh: '测试称号',
          nameCn: '测试称号',
          titleEn: 'Test <NAME>',
          titleZh: '测试 <NAME>',
          titleCn: '测试 <NAME>',
          affix: 'suffix',
          sourceAffix: null,
          tags: ['Prime'],
          reqEn: null,
          reqZh: null,
          reqCn: null,
          reqAuto: false,
          price: [],
          wikiaUrl: null,
          excludedFromCodex: false,
          secret: false,
        },
      ],
    },
  }
}

describe('library validation', () => {
  it('accepts valid library snapshots', () => {
    expect(validateLibrarySnapshots(fixture())).toEqual([])
  })

  it('reports duplicate ids and wrong palette size', () => {
    const library = fixture()
    library.glyphs.entries.push({ ...library.glyphs.entries[0]! })
    library.palettes.palettes[0]!.colors = library.palettes.palettes[0]!.colors.slice(0, 10)
    const errors = validateLibrarySnapshots(library)
    expect(errors.some((error) => error.includes('duplicate library glyph id'))).toBe(true)
    expect(errors.some((error) => error.includes('expected 90'))).toBe(true)
  })
})
