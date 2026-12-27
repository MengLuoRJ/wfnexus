# @wfnexus/gamedata-codex

WFNexus 游戏数据（资料库 / 图鉴 / 遗物）构建管线与数据快照包。

本包只负责**抓取、归一化、合并、校验、切分输出、加载**；不包含服务端路由/DTO、Web、移动端或小程序代码。迁移现有 server/web/mobile 不在本包范围内。

## 数据来源与优先级

**官方为主，WFCD 补齐，人工覆盖最后。**

| 数据 | 主来源 | 补充 |
| --- | --- | --- |
| 战甲/武器/同伴/装备/资源/配方 | 官方 `PublicExport`（en/zh）| WFCD 提供结构骨架与缺失字段 |
| MOD 名称/描述/极性/消耗/稀有度/等级效果 | 官方 `ExportUpgrades`（en/zh，含 `levelStats`） | WFCD 补分类、图标、掉落、标记等 |
| 槽位极性 / 光环 / 特殊功能槽 / 架势极性 | — | WFCD（官方导出无这些字段） |
| 图鉴：敌人/保育/物件/传说碎片 | 官方客户端原始导出 `ExportEnemies` / `ExportAnimals` / `ExportCodex` + `dict.*` | WFCD `Enemy.json` 补护盾/护甲/抗性/掉落 |
| 图鉴：鱼类 | 官方网页 `ExportResources` 名称/描述 | WFCD `Fish.json` 补图片/掉落/可交易 |
| 图鉴：任务 | 官方网页 `ExportKeys` 名称/描述 | WFCD `Quests.json` 补图片/图标等 |
| 遗物精炼奖励与概率 | 官方掉落表 `warframe.com/droptables` 的 Relics 分节 | WFCD `Relics.json` 做奖励名称→uniqueName 映射与兜底 |
| 遗物元数据 | 官方 `ExportRelicArcane`（en）+ 原始 `ExportRelics` | WFCD `Relics.json`（图标/入库状态） |
| 遗物出土地点 | 官方掉落表 `droptables` 的 Missions / relicByAvatar 等分节 | WFCD 地点（如有） |
| 官方掉落表全量解析 | `parseDroptables()`：解析全部 21 个分节（55,282 条） | 输出到 `data/droptables/`，并参与 catalog 掉落合并 |
| 遗物 Ducats | — | WFCD `Components.json`（沿用现状） |
| 浮印 glyphs | WFCD `Glyphs.json` + `i18n/zh.json` + 官方 raw `dict.*` | browse.wf `supplemental-data/glyphs.json`（兑换码/创作者信息/掉落）；CN 名称来自 `overrides/cn-terms.json` |
| 调色板 palettes | 社区固定版本 `warframe-color-picker@4333548` 色块 + 官方 raw `dict.*` 名称/描述 | 获取方式来自 `overrides/library-palette-acquisition.json`；CN 名称映射自维护 |
| 称号 titles | WFCD `Honoria.json` + 官方 raw `dict.*` Titles 词条 + 本包 catalog 兑换材料 | `overrides/cn-terms.json` 及脚本内置人工中文修正 |
| invigoration（Helminth 每周活化） | 官方 raw `ExportWarframes.json`（Suits 基础战甲）+ `dict.en/zh.json` + 本包 catalog 名称/图标 | 池顺序参与抽取：`overrides/invigoration-pool-order.json` 为经 oracle 对拍验证的当前游戏池顺序（集合须与上游一致）；20 条增益静态表（9 进攻 + 11 功能，含 Hildryn/Lavos 剔除的能量类） |
| 图标 | 官方 `ExportManifest` → `content.warframe.com/PublicExport/...` | WFCD jsDelivr CDN + `WFCD_IMAGE_REMAP` |
| 掉落表（catalog） | 官方 `droptables` 优先 + WFCD `warframe-drop-data` 独有来源 | 合并去重：归一化地点/稀有度后，官方 23,869 行 + WFCD 独有 34,705 行 = 58,574 行；掉落名称/实体链接沿用 WFCD 别名与官方新名称补全 |
| 国服中文 | **不在本包内**，由 WFNexus 自行维护 | 官方 zh 仅作为国际服简中基础 |

说明：

- `PublicExport` 网页清单只包含 16 个本地化导出文件；图鉴/遗物部分字段需要官方客户端原始导出（当前使用固定版本的 `warframe-public-export-plus` 镜像）。
- 官方 zh 导出中武器名可能带有 `（英文：XXX）` 注记，构建时会清理。

## 使用

包位于 `wfnexus/packages/gamedata-codex`，工作目录下执行：

```bash
pnpm data:fetch   # 拉取/缓存上游数据到 .cache/upstream
pnpm data:build   # 生成切分快照到 data/
pnpm data:verify  # 校验 manifest、文件哈希、快照结构与引用
pnpm type-check
pnpm test
pnpm compile      # 输出 dist/ 供其他包通过 import "@wfnexus/gamedata-codex" 使用
```

环境变量：

- `WFNEXUS_CODEX_CACHE_DIR`：上游缓存目录（默认 `.cache/upstream`）
- `WFNEXUS_CODEX_DATA_DIR`：快照输出目录（默认 `data/`）
- `WFNEXUS_CODEX_GENERATED_AT`：覆盖构建时间戳（用于可重复构建/测试）

## 输出结构

```
data/
  index.json                 # 数据集 manifest（版本、来源、文件哈希、计数）
  ids.json                   # id -> official uniqueName、legacyId 映射
  images.json                # uniqueName -> { url, source }
  report.json                # 覆盖率、官方匹配数、回退、droptables 解析与对账统计
  catalog/
    meta.json                # categories / places / rarities / 版本与来源
    items.json
    mods.json
    resources.json
    drop-names.json
    drop-rows.json
  codex/
    meta.json                # categories / groups / factions
    entries.json
  relics/
    meta.json                # refinements / eras
    items.json               # 奖励物品（按官方 uniqueName 派生的 id）
    relics.json
  droptables/
    meta.json                # 官方掉落表分节索引与来源
    sections/<section>.json  # 官方掉落表 21 个分节的解析结果（共 55,282 条）
  library/
    glyphs.json              # 浮印 1,741 条（含来源/掉落/creator 信息）
    palettes.json            # 调色板 67 个 × 90 色
    titles.json              # 称号 236 条
  invigoration/
    meta.json                # sourceVersion / poolHash / 版本与来源
    pool.json                # 有序基础战甲池（含英文代号、名称、图标、禁能量标记）
    buffs.json               # 20 条活化增益（9 进攻 + 11 功能，2 条 energyBased）
```

运行时可从包入口导入加载器：

```ts
import {
  loadCatalogSnapshot,
  loadCodexSnapshot,
  loadRelicsSnapshot,
  loadLibrarySnapshots,
  loadDatasetManifest,
  loadIdMap,
  loadImageMap,
  verifyManifestFiles,
} from '@wfnexus/gamedata-codex'
```

## ID 规则

- 实体主键身份以官方 `uniqueName` 为准；官方没有的条目使用 WFCD 的 `uniqueName`（同样为 Lotus 路径），并记录在 `ids.json`。
- 对外 `id` 由 `uniqueName` 确定性派生：`hashId(prefix, uniqueName)`（`prefix-slug-<sha1前8>`），与旧 WFNexus 快照中的物品/MOD/资源/图鉴 id 规则保持兼容。
- 遗物 id 由 Intact 状态官方 `uniqueName` 派生；旧的可读 id（如 `lith-a1`）记录为 `legacyId` 并写入 `ids.json.legacyIdMap`。
- 遗物奖励物品 id 与 catalog 物品 id 规则一致（`hashId('item', uniqueName)`），便于后续与资料库物品互链。
- 掉落地点/名称的官方 uniqueName 化仍留待后续迭代（当前掉落实体链接仍指向 catalog id）。

## 图标重映射

- `ExportManifest.json` 命中时使用官方图标：`https://content.warframe.com/PublicExport<textureLocation>`。
- 未命中时回退 WFCD jsDelivr CDN，并在 `src/merge/images.ts` 维护 `WFCD_IMAGE_REMAP`（如 `AmphisMelee.png` → `Amphis.png`），所有构建脚本不再各自拼接 CDN 名称。

## 校验

`pnpm data:verify` 检查：

- `index.json` 中每个文件的字节数与 sha256；
- catalog：id/uniqueName 唯一、名称非空、掉落索引与实体引用合法；
- codex：id/uniqueName 唯一、必填字段非空；
- relics：id 唯一、纪元合法、奖励 itemId 存在、奖励概率数组长度与 `refinements` 一致。

`pnpm data:build` 在写出前也会执行同样的结构与引用校验，失败即中止。

## 当前进度与后续待办

已完成：
- 遗物：839/839 官方奖励表 + 精炼概率、839/839 官方元数据（`ExportRelicArcane` + 原始 `ExportRelics`）、官方出土地点（57 个遗物、6,687 行地点）。
- 官方 droptables 通用解析器 `parseDroptables()`：21 个分节 / 55,282 条记录，构建报告包含按分节计数与现有 WFCD 掉落名称/地点的对账统计。
- 资料库 library 模块：浮印 1,741（492 条含来源）、调色板 67 × 90 色、称号 236（全部含中文标题）。
- 官方 raw `ExportArcanes` 富化：官方名称/中文名/等级效果渲染（172 条奥术匹配，catalog itemsMatched 从 1,066 提升到 1,270，剩余 18 条未官方匹配：13 条新奥术、Helminth 等）；Kitgun 部件与 Forma 的 `/Lotus/StoreItems/` 路径别名也补上官方覆盖。
- catalog 掉落源合并：官方 droptables 为主，WFCD 补齐官方页面未列来源（集团/武形/航道/历史事件等）；catalog 输出 58,574 行（官方 23,869 + WFCD 独有 34,705），掉落名称 4,425（实体链接含 Follie/Brysko/Chips 等官方新名称），并为物品重建官方+WFCD 合并后的 `drops` 列表（含配方子项 recipeIndex）。

待办：
- 官方 UI 图标覆盖不足时的完整清单与兜底策略；Codex 敌人图标目前仍使用本地化路径（`/codex/enemies/*.webp`）由后续静态资源构建处理。
- 掉落表中未链接实体的名称（1499/4425）可继续补充人工别名映射（多为礼包/货币/未加入 catalog 的新内容）。
- 与 WFNexus server/web/mobile 的迁移另行安排。
