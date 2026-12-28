import { describe, expect, it } from 'vitest'
import {
  BUILTIN_GAME_KEYWORDS,
  gameKeywords,
  matchKeyword,
  pickBestWindowSource,
  scoreWindowSource,
  type WindowProcessInfo,
} from '../matching'

function processMap(entries: Record<string, string>): Map<string, WindowProcessInfo> {
  return new Map(Object.entries(entries).map(([id, processName]) => [id, { processName }]))
}

describe('game window matching', () => {
  it('includes built-in Warframe, WF and Chinese keywords alongside custom entries', () => {
    const keywords = gameKeywords('MyGame，星甲;  WF')
    expect(keywords).toContain('warframe')
    expect(keywords).toContain('wf')
    expect(keywords).toContain('星际战甲')
    expect(keywords).toContain('mygame')
    expect(keywords).toContain('星甲')
    expect(BUILTIN_GAME_KEYWORDS).toContain('Warframe.x64')
  })

  it('matches the game by process name even when the window title is localized', () => {
    const sources = [
      { id: 'window:100:0', name: '战甲枢纽 WFNexus' },
      { id: 'window:200:0', name: '星际战甲' },
      { id: 'window:300:0', name: 'Warframe Wiki - Google Chrome' },
    ]
    const map = processMap({ '100': 'electron', '200': 'Warframe.x64', '300': 'chrome' })
    const best = pickBestWindowSource(sources, gameKeywords(''), map)
    expect(best?.source.id).toBe('window:200:0')
    expect(best?.processName).toBe('Warframe.x64')
    expect(best?.matchedBy).toBe('process')
  })

  it('does not select a browser window whose title merely mentions Warframe', () => {
    const source = { id: 'window:300:0', name: 'Warframe Wiki - Google Chrome' }
    const map = processMap({ '300': 'chrome' })
    expect(scoreWindowSource(source, gameKeywords(''), map)).toBeNull()
  })

  it('matches WF only as a standalone token', () => {
    expect(matchKeyword('Workflow Dashboard', 'wf')).toBe(0)
    expect(matchKeyword('WF Launcher', 'wf')).toBeGreaterThan(0)
    expect(matchKeyword('Warframe', 'warframe')).toBe(100)
  })

  it('falls back to window titles when process metadata is unavailable', () => {
    const sources = [
      { id: 'window:1:0', name: 'Warframe' },
      { id: 'window:2:0', name: 'Notepad' },
      { id: 'window:3:0', name: '星际战甲' },
    ]
    const best = pickBestWindowSource(sources, gameKeywords(''), new Map())
    expect(best?.source.name).toBe('Warframe')
    expect(best?.matchedBy).toBe('title')
  })
})
