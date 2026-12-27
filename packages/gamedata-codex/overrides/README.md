# Overrides

Self-maintained inputs used by the `@wfnexus/gamedata-codex` build pipeline.

| Path | Used by | Source / notes |
| --- | --- | --- |
| `cn/cn-terms.json` | CN name matcher (`src/localization/cn.ts`), library builder | Self-maintained CN terminology table: explicit entries, `frameCn`, `questCn` (expanded with Prime/Incarnon/warframe/quest entries) |
| `library/library-palette-acquisition.json` | Library palettes | Curated acquisition text (en/zh) for palettes |
| `riven/riven-weapons.json` | Riven builder | Riven weapon eligibility seed (`class`, `isBow`, `ips`) |
| `worldstate/node-names.json` | Worldstate helpers | CN node names + Global zh names; CN names self-maintained, new-node fallback from official zh-hans `ExportRegions` |
| `worldstate/hubs.json` | Worldstate helpers | Static bounty hub/challenge structure snapshot |
| `worldstate/market-zh.json` | Worldstate helpers | Shop / market reward Chinese names |
| `invigoration/invigoration-pool-order.json` | Invigoration builder | Verified game pool order for Helminth weekly invigoration; must match upstream ExportWarframes suit set |
