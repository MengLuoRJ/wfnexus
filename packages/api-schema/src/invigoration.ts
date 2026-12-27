/**
 * Public API contract types for the `invigoration` module.
 * Generated from wfnexus-server/src/public-api/invigoration.ts — do not edit by hand.
 */

export type InvigorationRealm = 'global' | 'cn'

export type InvigorationLang = 'zh-CN' | 'en'

export type InvigorationBasis = 'first_visit_assumed' | 'prev_provided' | 'observed'

export type InvigorationBuffKind = 'offensive' | 'utility'

export type InvigorationRecordSource = 'confirm' | 'import'

export interface InvigorationPoolEntry {
  uniqueName: string
  codename: string
  name: string
  imageUrl: string | null
}

export interface InvigorationBuff {
  uniqueName: string
  kind: InvigorationBuffKind
  effect: string
  energyBased: boolean
}

export interface InvigorationMeta {
  schemaVersion: 1
  realm: InvigorationRealm
  lang: InvigorationLang
  dataVersion: string
  sourceVersion: string
  poolHash: string
  dataGeneratedAt: string
  serverTime: string
  weekIndex: number
  resetsAt: string
}

export interface InvigorationOptions {
  meta: InvigorationMeta
  pool: InvigorationPoolEntry[]
  buffs: InvigorationBuff[]
}

export interface InvigorationPair {
  warframe: InvigorationPoolEntry
  offensive: { uniqueName: string; effect: string }
  utility: { uniqueName: string; effect: string }
}

export interface InvigorationResult {
  meta: InvigorationMeta & {
    peek: boolean
    basis: InvigorationBasis
  }
  name: string
  prev: string[]
  pairs: InvigorationPair[]
}

export interface InvigorationRecord {
  id: string
  realm: InvigorationRealm
  playerName: string
  suits: string[]
  observedWeekIndex: number
  source: InvigorationRecordSource
  updatedAt: string
}

export interface InvigorationRecords {
  realm: InvigorationRealm
  items: InvigorationRecord[]
  serverTime: string
}

export interface InvigorationRecordInput {
  realm?: InvigorationRealm
  playerName: string
  weekIndex: number
  suits: string[]
  source?: InvigorationRecordSource
}

export interface InvigorationDeleteResult {
  ok: true
  deleted: boolean
}
