import { describe, expect, it } from 'vitest'
import {
  formatLegalDate,
  getLegalDoc,
  parseLegalFrontmatter,
  renderLegalMarkdown,
} from '@/lib/legal'

describe('legal documents', () => {
  it.each(['privacy', 'terms'] as const)('%s exists in Chinese and English with matching version metadata', (slug) => {
    const zh = getLegalDoc(slug, 'zh-CN')
    const en = getLegalDoc(slug, 'en-US')

    expect(zh.doc).not.toBeNull()
    expect(en.doc).not.toBeNull()
    expect(zh.actualLocale).toBe('zh-CN')
    expect(en.actualLocale).toBe('en-US')
    expect(zh.isFallback).toBe(false)
    expect(en.isFallback).toBe(false)
    expect(zh.available).toEqual(['zh-CN', 'en-US'])

    expect(zh.doc?.version).toBe(en.doc?.version)
    expect(zh.doc?.updated).toBe(en.doc?.updated)
    expect(zh.doc?.effectiveDate).toBe(en.doc?.effectiveDate)
    expect(zh.doc?.toc.length).toBeGreaterThan(0)
    expect(zh.doc?.toc.length).toBe(en.doc?.toc.length)
    expect(zh.doc?.html).not.toContain('order:')
  })

  it('wraps markdown tables for horizontal scrolling', () => {
    const zh = getLegalDoc('privacy', 'zh-CN').doc
    const en = getLegalDoc('privacy', 'en-US').doc
    expect(zh?.html).toContain('class="legal-table-wrap"')
    expect(en?.html).toContain('class="legal-table-wrap"')
  })

  it('maps zh-Hans to Chinese and falls back to Chinese for unsupported locales', () => {
    const hans = getLegalDoc('privacy', 'zh-Hans')
    expect(hans.actualLocale).toBe('zh-CN')
    expect(hans.isFallback).toBe(false)

    const fallback = getLegalDoc('terms', 'fr-FR')
    expect(fallback.requestedLocale).toBe('zh-CN')
    expect(fallback.actualLocale).toBe('zh-CN')
    expect(fallback.isFallback).toBe(false)

    const english = getLegalDoc('privacy', 'en-GB')
    expect(english.actualLocale).toBe('en-US')
    expect(english.doc?.title).toBe('Privacy Policy')
  })

  it('renders headings with stable anchors and strips frontmatter', () => {
    const doc = getLegalDoc('terms', 'zh-CN').doc
    expect(doc?.html).toContain('<h2 id="1-协议范围">1. 协议范围</h2>')
    expect(doc?.html).not.toContain('effectiveDate')
    expect(doc?.toc[0]).toMatchObject({ id: '1-协议范围', depth: 2 })
  })

  it('parses frontmatter and formats dates', () => {
    const parsed = parseLegalFrontmatter(
      "---\ntitle: 'Test'\ndescription: \"Desc\"\norder: 3\nversion: '2.0'\nupdated: '2026-01-02'\neffectiveDate: '2026-01-03'\n---\nBody",
    )
    expect(parsed.meta).toEqual({
      title: 'Test',
      description: 'Desc',
      order: 3,
      version: '2.0',
      updated: '2026-01-02',
      effectiveDate: '2026-01-03',
    })
    expect(parsed.body).toBe('Body')
    expect(formatLegalDate('2026-12-24', 'en-US')).toContain('2026')
  })

  it('sanitizes rendered legal markdown before handing it to v-html', () => {
    const rendered = renderLegalMarkdown(
      '## 标题\n\n<script>alert(1)</script><a href="javascript:alert(1)" onclick="alert(2)">x</a>',
    )
    expect(rendered.html).not.toContain('<script')
    expect(rendered.html).not.toContain('javascript:')
    expect(rendered.html).not.toContain('onclick')
    expect(rendered.html).toContain('<h2 id="标题">')
    expect(rendered.toc).toEqual([{ id: '标题', text: '标题', depth: 2 }])
  })

  it('derives heading text and anchors from parsed DOM nodes', () => {
    const rendered = renderLegalMarkdown('## Hello <em>World</em>\n\n## Hello World')
    expect(rendered.toc).toEqual([
      { id: 'hello-world', text: 'Hello World', depth: 2 },
      { id: 'hello-world-2', text: 'Hello World', depth: 2 },
    ])
    expect(rendered.html).toContain('<h2 id="hello-world-2">Hello World</h2>')
  })
})
