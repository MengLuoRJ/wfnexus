import { describe, expect, it } from 'vitest'
import { parseIndexEntries } from '../src/fetch.js'

describe('PublicExport index parsing', () => {
  it('parses localised and shared manifest entries', () => {
    const entries = parseIndexEntries(
      [
        'ExportWarframes_en.json!00_abc123',
        'ExportRecipes_en.json!00_same',
        'ExportManifest.json!00_manifest',
      ].join('\r\n'),
    )
    expect(entries).toEqual([
      { fileName: 'ExportWarframes_en.json', baseName: 'ExportWarframes.json', hash: '00_abc123' },
      { fileName: 'ExportRecipes_en.json', baseName: 'ExportRecipes.json', hash: '00_same' },
      { fileName: 'ExportManifest.json', baseName: 'ExportManifest.json', hash: '00_manifest' },
    ])
  })

  it('throws on malformed lines', () => {
    expect(() => parseIndexEntries('ExportBroken_en.json')).toThrow(/Malformed/)
  })
})
