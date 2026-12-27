# Overrides

Self-maintained inputs used by the `@wfnexus/gamedata-codex` build pipeline.

| Path | Used by | Source / notes |
| --- | --- | --- |
| `cn/cn-terms.json` | CN name matcher (`src/localization/cn.ts`), library builder | Self-maintained CN terminology table: explicit entries, `frameCn`, `questCn` (expanded with Prime/Incarnon/warframe/quest entries; U45 names cross-checked with official CN announcement) |
| `cn/cn-strings.json` | CN long-text overlays (`src/localization/cn-strings.ts`) | Self-maintained per-`uniqueName` CN description/passive/ability/effect text; seeded with official CN announcement text for U45 Brysko (幽都暗探) |
| `library/library-palette-acquisition.json` | Library palettes | Curated acquisition text (en/zh) for palettes |
| `riven/riven-weapons.json` | Riven builder | Riven weapon eligibility seed (`class`, `isBow`, `ips`) |
| `worldstate/node-names.json` | Worldstate helpers | CN node names + Global zh names; CN names self-maintained, U45 Tau nodes cross-checked with official CN announcement |
| `worldstate/hubs.json` | Worldstate helpers | Static bounty hub/challenge structure snapshot |
| `worldstate/market-zh.json` | Worldstate helpers | Shop / market reward Chinese names |
| `invigoration/invigoration-pool-order.json` | Invigoration builder | Verified game pool order for Helminth weekly invigoration; must match upstream ExportWarframes suit set |
