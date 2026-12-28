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
| 浮印 glyphs | WFCD `Glyphs.json` + `i18n/zh.json` + 官方 raw `dict.*` | browse.wf `supplemental-data/glyphs.json`（兑换码/创作者信息/掉落）；CN 名称来自 `overrides/cn/cn-terms.json` |
| 调色板 palettes | 社区固定版本 `warframe-color-picker@4333548` 色块 + 官方 raw `dict.*` 名称/描述 | 获取方式来自 `overrides/library/library-palette-acquisition.json`；CN 名称映射自维护 |
| 称号 titles | WFCD `Honoria.json` + 官方 raw `dict.*` Titles 词条 + 本包 catalog 兑换材料 | `overrides/cn/cn-terms.json` 及脚本内置人工中文修正 |
| 国服中文名称表 | `overrides/cn/cn-terms.json`（1,343 条显式对照 + 193 战甲 + 50 任务，含全部 178 个 Prime、45 个 Incarnon、20 个套装卡与 25 个陶荣专精节点显式条目） | `overrides/worldstate/node-names.json`（281/281 节点 CN 名，U45 陶星系节点按国服官方公告校对）；匹配顺序：显式表 → Prime/Incarnon 后缀 → 前缀 → 术语替换 → `nameZh` 回退 |
| 国服长文本（技能/被动/描述/效果） | `overrides/cn/cn-strings.json`（按官方 `uniqueName` 维护；首批录入 U45 新战甲幽都暗探的官方国服文本）+ 构建时确定性 CN 术语归一化 | 输出可选 `descriptionCn` / `passiveCn` / `abilities[].nameCn` / `abilities[].descriptionCn` / `effects[].cn`、codex `descriptionCn` / `transmissionCn`；未显式覆盖且术语归一化后与 Global zh 相同的字段由消费端回退到官方 `descriptionZh` / `zh` |
| 数据来源标记（内部） | catalog 每条 item/mod/resource 输出 `dataSource: 'official' \| 'wfcd'` | 仅数据层内部使用，**界面不展示 WFCD 字样**；当前 207 条 WFCD-only MOD：Focus Way 105 + Plexus Mod 82 + Mod Set Mod 20 |
| worldstate 静态辅助 | 官方网页 `ExportRegions`（节点等级 281）+ WFCD drop-data（`rewards.json` 可用本包合并掉落替代）+ browse.wf `arbys.txt` / `sp-incursions.txt` 日程快照 | `overrides/worldstate/{node-names,hubs,market-zh}.json` 为自维护静态表；**不含动态世界状态 feed/解析** |
| components（部件/形态/蓝图） | 官方 `ExportResources` + `ExportRecipes` + `ExportManifest` + WFCD Misc + `dict.*` | 177 条：119 部件（Equinox、登陆艇、Amp/K-Drive/Ship Segment 等）+ 2 形态 + 56 蓝图；全部有官方图标，79 带配方，116 有掉落 |
| cosmetics（场景/装饰/幻纹/纹章/护甲/外观/披饰/表情/幻影装置） | 官方 `ExportResources` + `ExportManifest` + raw `dict.*` + WFCD Misc + 官方掉落名称 | 5,143 条：场景 249、装饰 1,371、Noggle 216、幻影装置 15、幻纹 99、纹章 326、护甲 1,400、皮肤 1,012、披饰 296、表情 144、Stencil 15；无官方图标的条目保持 `imageUrl: null` |
| currencies（货币） | 官方资源（Aya/Kuva）+ raw `dict.*` + 官方掉落名称 | 6 条：Credits、Endo、Kuva、Aya、Höllars、Bits；掉落名称解析数量（quantity） |
| consumables（加成器/消耗品） | 官方 StoreItem 图标 + 官方掉落名称 | 10 条基础/3 天 Booster 实体 |
| railjack（航道部件/武器） | raw `dict.en/zh` 的 CrewShip 词条 | 156 条：48 部件 + 108 武器（含 Lavan/Vidar/Zetki Mk I-IV）；名称/中文描述/掉落完整，图标与 uniqueName 待补 |
| landingCraft（登陆艇） | WFCD `Misc.json` type Orbiter + 官方 Manifest | catalog.items 的 `landingCraft` 分类，Liset / Mantis / Xiphos / Scimitar / Parallax / Nightwave / Skaut / Railjack 共 8 条 |
| 统一实体引用（EntityRef） | 全局 `drop-names.json` 使用 `{ module, kind, id }` | 当前 4,425 个掉落名称中 4,327 个已链接（97.8%）：catalog 3,306 / cosmetics 597 / railjack 144 / components 127 / relics 87 / currencies 56 / consumables 10；未链接 98 |
| market（市场物品目录） | Warframe Market v2 公共 API：`/versions`、`/items`（`Language: zh-hans`，带 UA） | 本包 catalog 提供图标/实体/libraryRef/modMeta；排除 riven 标签；第三方数据独立刷新 |
| crafting（锻造/配方树） | 官方 raw `ExportRecipes.json` + `ExportResources.json` + `dict.en/zh.json` | WFCD `i18n/zh.json`、本包 catalog（名称/图标/实体/掉落） |
| riven（裂罅规则/武器） | 自维护规则 `riven@u45-2026-12-22` + `overrides/riven/riven-weapons.json` | 本包 catalog 提供武器身份/图标；官方已固定裂罅倾向，不随武器变化 |
| invigoration（Helminth 每周活化） | 官方 raw `ExportWarframes.json`（Suits 基础战甲）+ `dict.en/zh.json` + 本包 catalog 名称/图标 | 池顺序参与抽取：`overrides/invigoration/invigoration-pool-order.json` 为经 oracle 对拍验证的当前游戏池顺序（集合须与上游一致）；20 条增益静态表（9 进攻 + 11 功能，含 Hildryn/Lavos 剔除的能量类） |
| 图标 | 官方 `ExportManifest` → `content.warframe.com/PublicExport/...` | WFCD jsDelivr CDN + `WFCD_IMAGE_REMAP` |
| 掉落表（catalog） | 官方 `droptables` 优先 + WFCD `warframe-drop-data` 独有来源 | 合并去重：归一化地点/稀有度后，官方 23,869 行 + WFCD 独有 34,705 行 = 58,574 行；掉落名称/实体链接沿用 WFCD 别名与官方新名称补全 |
| 国服中文 | 本包内自维护（`overrides/cn/*`） | 官方 zh 作为国际服简中基础；CN 名称/长文本通过显式表 + 确定性术语归一化生成，不依赖自动机器翻译 |

说明：

- `PublicExport` 网页清单只包含 16 个本地化导出文件；图鉴/遗物部分字段需要官方客户端原始导出（当前使用固定版本的 `warframe-public-export-plus` 镜像）。
- 官方 zh 导出中武器名可能带有 `（英文：XXX）` 注记，构建时会清理。
- 资源目录包含 WFCD `Resources.json`、Misc 中实际的经典 `MiscItems` 资源、佩里塔稀有标本（Medallion）与阿耶檀识塑像（Ayatan Sculpture）；伪条目（周常挑战 `Challenges/...`、`MuseumDogTag` 占位）与不可玩战甲伪条目 `Helminth` 会过滤。

### 国服长文本（技能/效果/描述）

国服没有公开的 `PublicExport` 本地化导出（`content-zhpt.wf.qq.com/PublicExport/*` 返回 404），因此长文本不依赖抓取官方接口，而采用：

1. **显式覆盖表**：`overrides/cn/cn-strings.json` 以官方 `uniqueName` 为键，维护 `descriptionCn`、`passiveCn`、`abilities[].nameCn/descriptionCn`、`effectsCn`，构建时写入快照可选 `*Cn` 字段；首批已按国服官方公告录入幽都暗探。
2. **确定性术语归一化**：`localizeCnText()` 基于国服名称表的战甲名与术语（Sentient→灵煞、Tau→陶、Tauron→陶荣、Corpus→科普斯、Grineer→克隆尼、Tenno→天诺、Helminth→赫明斯等）改写 Global zh 长文本，只在与 Global zh 不同时写入 `*Cn` 字段；不调用机器翻译。当前派生覆盖：物品描述 329 / 被动 77 / 技能描述 293 / 效果 451，MOD 效果 949，资源描述 121，图鉴描述 303 / 通讯 16。
3. **国际服中文回退**：未显式覆盖且归一化后相同的字段继续由消费端按 `cn ?? zh` 回退到官方 `descriptionZh` / `effects[].zh`。
4. **后续批量补齐**：每次国服更新公告（含新战甲技能/新资源说明）+ 国服维基/人工校对录入显式覆盖表；同一 `uniqueName` 下可逐字段更新，不要求一次填满。

## 使用

包位于 `wfnexus/packages/gamedata-codex`，工作目录下执行：

```bash
pnpm data:fetch   # 拉取/缓存上游数据到 .cache/upstream
pnpm data:build   # 生成切分快照到 data/
pnpm data:verify  # 校验 manifest、文件哈希、快照结构与引用
pnpm data:verify-cache # 校验上游缓存文件、JSON 结构、fetch-lock 哈希
pnpm data:diff <dirA> <dirB> # 对比两个数据集目录的模块差异（新增/移除/计数）
pnpm type-check
pnpm test
pnpm compile      # 输出 dist/ 供其他包通过 import "@wfnexus/gamedata-codex" 使用
```

环境变量：

- `WFNEXUS_CODEX_CACHE_DIR`：上游缓存目录（默认 `.cache/upstream`）
- `WFNEXUS_CODEX_DATA_DIR`：快照输出目录（默认 `data/`）
- `WFNEXUS_CODEX_GENERATED_AT`：覆盖构建时间戳（用于可重复构建/测试）

## 刷新 SOP

- **随游戏更新/热修**：`pnpm data:fetch`（官方 PublicExport index hash 变化会自动重拉对应文件），随后 `pnpm data:build && pnpm data:verify`。
- **pinned 上游**（WFCD warframe-items / warframe-drop-data、raw export mirror、color-picker）：升级版本时修改 `src/config.ts` 的 ref 并重新 fetch/build/verify。
- **官方 droptables / browse.wf schedules / Warframe Market**：独立于游戏版本刷新；`data:fetch --force` 会重拉全部上游，也可手动替换对应缓存文件后重新 build；market 的 WM 版本写入 `market/meta.json` 与 `dataVersion`。
- **自维护 overrides**（`overrides/cn/cn-terms.json`、palette acquisition、riven seed、worldstate node-names/hubs/market-zh、invigoration 池顺序）：直接修改文件后重新 build；变更需在提交中说明来源。`invigoration-pool-order.json` 仅调整顺序，若上游战甲集合变化会构建报错，需要重新与 golden vectors / oracle 对拍后再更新。
- 提交前建议：`pnpm data:verify-cache && pnpm data:build && pnpm data:verify && pnpm test && pnpm type-check`；升级/刷新时可用 `pnpm data:diff <旧数据目录> <新数据目录>` 查看各模块新增/移除与计数变化。

## 输出结构

```
data/
  index.json                 # 数据集 manifest（版本、来源、文件哈希、计数）
  ids.json                   # id -> official uniqueName、legacyId 映射
  images.json                # uniqueName -> { url, source }
  report.json                # 覆盖率、官方匹配数、回退、droptables 解析与对账统计
  catalog/
    meta.json                # categories / places / rarities / 版本与来源
    items/
      index.json             # 轻量索引：id/name/category/icon + shard 文件与哈希
      warframes.json         # 按分类分片：warframes/primary/secondary/melee/companions/archwing/arcanes/landingCraft/gear
    mods/
      index.json             # 轻量索引：id/name/type/rarity/icon + shard 文件与哈希
      warframes.json         # 按类型组分片：warframes/primary/secondary/melee/companions/stances/archwing/rivens/focus/railjack/sets/artifact/other
    resources.json
    drop-names.json          # 掉落名称（en/zh/cn；entity: { module, kind, id } | null，可带 quantity/blueprint）
    drop-rows.json
  codex/
    meta.json                # categories / groups / factions
    index.json               # 轻量索引 + shard 文件与哈希
    categories/enemies.json  # 按 category 分片：enemies/fish/conservation/objects/lore/quests
  components/
    entities.json            # 部件/形态/蓝图（含 parent/recipe/drops）
  cosmetics/
    meta.json
    index.json               # 轻量索引 + shard 文件与哈希
    scene.json               # 按 kind 分片：scene/decoration/noggle/simulacrum/syandana/emote/stencil/armor/skin/sigil/ephemera
  currencies/
    currencies.json          # 货币实体（Credits/Endo/Kuva/Aya/Höllars/Bits）
  consumables/
    entities.json            # Booster 等消耗品实体
  railjack/
    parts.json               # Railjack Mk I-III 部件实体
  relics/
    meta.json                # refinements / eras
    index.json               # 轻量索引 + shard 文件与哈希
    items.json               # 奖励物品（按官方 uniqueName 派生的 id）
    eras/lith.json           # 按纪元分片：lith/meso/neo/axi/requiem/vanguard
  droptables/
    meta.json                # 官方掉落表分节索引与来源
    sections/<section>.json  # 官方掉落表 21 个分节的解析结果（共 55,282 条）
  library/
    glyphs.json              # 浮印 1,741 条（含来源/掉落/creator 信息）
    palettes.json            # 调色板 67 个 × 90 色
    titles.json              # 称号 236 条
  crafting/
    meta.json                # categories / 版本与来源
    targets.json             # 可制造目标
    recipes.json             # 结果 uniqueName → 配方
    nodes.json               # 材料树节点（名称/实体/图标/掉落）
  riven/
    meta.json                # rulesVersion / disposition / maxRank / classes / shapes
    stats.json               # 50 个裂罅词条属性表
    weapons.json             # 636 把裂罅武器
  market/
    meta.json                # WM 目录版本（dataVersion）/ 排除标签 / 来源
    items.json               # 3997 个可交易物品（WM v2 目录 + catalog 映射）
  worldstate/
    meta.json                # 静态辅助表来源/版本
    node-levels.json         # 281 个节点等级
    node-names.json          # 官方 zh + CN 节点译名（468 keys / 251 global）
    hubs.json                # 赏金 hub 结构（6 个 generated）
    market-zh.json           # 商店/商品中文名（242）
    rewards.json             # Sortie/Archon/Bounty 奖励（en/zh/cn；10 个赏金 hub，含熔城 Casino/Docks/Junkyard 4 档）
    schedules/
      arbitration.json       # 仲裁 44,056 条（browse.wf 基线）
      incursions.json        # 钢路入侵 1,337 条（browse.wf 基线）
  invigoration/
    meta.json                # sourceVersion / poolHash / 版本与来源
    pool.json                # 有序基础战甲池（含英文代号、名称、图标、禁能量标记）
    buffs.json               # 20 条活化增益（9 进攻 + 11 功能，2 条 energyBased）
```

### 按访问边界分片

为了降低内存占用、静态缓存失效范围和单次读取体积，以下大数据集合按访问边界拆分为 shard，并附带轻量 `index.json`（包含 `shardKey`、每个 shard 的 `file/count/bytes/sha256` 以及 id/name/icon 摘要）：

- `catalog/items/*`：按 category 分片
- `catalog/mods/*`：按 MOD 类型组分片（warframes/primary/secondary/melee/companions/stances/archwing/rivens/focus/railjack/sets/artifact/other）
- `cosmetics/*`：按 kind 分片（scene/decoration/noggle/simulacrum/syandana/emote/stencil/armor/skin/sigil/ephemera）
- `codex/categories/*`：按 category 分片
- `relics/eras/*`：按 era 分片
- `worldstate/schedules/*`：拆分为 arbitration / incursions

现有包入口的加载器仍返回完整的领域快照（内部会自动合并 shard），Server 可先用 `index.json` 建内存索引，再按需读取 shard；每个模块的 `index.json` 也记录在 manifest 的 `modules.*.files` 中并参与 hash 校验。旧的聚合文件（`catalog/items.json`、`catalog/mods.json`、`codex/entries.json`、`relics/relics.json`、`cosmetics/entities.json`、`worldstate/schedules.json`）不再生成。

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
- crafting 模块：998 targets / 1,955 recipes / 2,660 nodes（官方 raw `ExportRecipes` + catalog，catalog 解析 1,222 项；资源目录补全后较此前多解析 4 个目标）。
- market 模块：3,997 个可交易物品（排除 8 条 riven/veiled），WM 版本 `2026-12-18T08:56:57`；1,941 条映射到 catalog libraryRef/官方图标，1,406 条含 MOD 元数据；来源为第三方 Warframe Market v2，独立刷新。
- worldstate 静态辅助模块：节点等级 281（官方 ExportRegions）、节点译名 CN 468 keys / Global 251、hubs 6、market-zh 242、sortie 奖励 17、赏金 hub 10（新增熔城 Casino/Docks/Junkyard 各 4 档）、仲裁 44,056 条 / 钢路入侵 1,337 条（browse.wf 基线）；仅静态辅助，不含动态 worldstate feed。
- riven 模块：636 把武器 / 50 个词条 / 5 个 class / 4 种形状，并内嵌基础属性、配装定义（42 Mods / 15 Arcanes）与评分规则；规则版本 `riven@u45-2026-12-27`，倾向固定 1.2。
- 官方 raw `ExportArcanes` 富化：官方名称/中文名/等级效果渲染（172 条奥术匹配，catalog itemsMatched 1,274 / 1,287，剩余 13 条未官方匹配：均为 U45 新奥术，已由 WFCD 兜底）；Kitgun 部件、Specter Regiment 与 Forma 的 `/Lotus/StoreItems/` 路径别名也补上官方覆盖。
- catalog 掉落源合并：官方 droptables 为主，WFCD 补齐官方页面未列来源（集团/武形/航道/历史事件等）；catalog 输出 58,574 行（官方 23,869 + WFCD 独有 34,705），掉落名称 4,425（实体链接含 Follie/Brysko/Chips 等官方新名称），并为物品重建官方+WFCD 合并后的 `drops` 列表（含配方子项 recipeIndex）。

待办：
- 官方 UI 图标覆盖不足时的完整清单与兜底策略；Codex 敌人图标目前仍使用本地化路径（`/codex/enemies/*.webp`）由后续静态资源构建处理。
- 掉落名称规则化补全：未链接实体名称已按规则补充常见中文（Credits/Endo/Relic/Kuva/Forma/Booster/Adapter 等），并在 report 输出 `localizedNames`；当前 unlinked 98（保留英文回退及报告），多为集团/活动/装饰蓝图等非 catalog 实体。
- 新增 `data:verify-cache` 缓存完整性校验（当前 64 个文件通过）。
- 新增 `data:diff <dirA> <dirB>` 数据集差异对比（各模块新增/移除/计数），以及基于已生成 `data/` 的加载器+校验器集成测试。
- 国服中文名称表补全：战甲 193（补齐 Bonewidow/Voidrig/Brysko=幽都暗探/Helminth 等）、任务 50（U45 `Tau` = 陶星系）、Prime 178 项全部有显式对照（新增 32 项/21 个基础武器）、Incarnon Genesis 45 项全部显式（含 Okina）、节点 281/281 均有 CN 名（新增 31 个 2026 节点，U45 陶星系节点按国服公告补全）。catalog/codex/relics/crafting/riven/market 快照新增 `nameCn` 字段（遗物奖励物品为 `cn`），不再依赖运行时转换。
- 掉落名称三语补齐：`dropNames` 新增 `cn` 字段；已链接项使用实体 CN 名（修复 `Systems/Chassis` 等部件后缀翻译，如 `Brysko Systems Blueprint` → 幽都暗探 系统蓝图），未链接项套用 CN 术语替换（如 `Lith P10 Relic` → 丽斯 P10 遗物）；worldstate 奖励行同步输出 `cn`。
- 官方 zh 文本清理：移除 623 条物品描述开头的 `（英文：XXX）` 注记（新增 `cleanOfficialZhDescription`）。
- 资源目录补全：517 → 611（补入 `MiscItems` 经典资源如 Neurodes/Ferrite/Nitain Extract、6 条佩里塔标本、11 条阿耶檀识塑像，移除周常挑战伪资源与 `MuseumDogTag` 占位）；新增 `dataSource` 内部来源字段。
- 国服名称与长文本续补：20 个 Mod Set 卡补齐中文名（如 `Augursetmod` → 预言者套装）；25 个 Tauron 节点按官方 41 更新说明 + 国服「陶荣」术语补中文名（如 `Lorak Tauron Strike` → 落书陶荣打击）；派生 CN 长文本字段写入 catalog/codex。
- 未完成：旧版 80 条专精节点（Focus 2.0 路线）中文名暂无公开权威国服来源，仍显示英文；`SampleAntiqueUpgrade` 占位 MOD 仍保留。
- 官方匹配剩 13 条：U45 新增 13 个奥术（WFCD 已含中英文名称与 6 级效果，官方 raw 导出镜像暂未收录）；已移除不可玩伪战甲 `Helminth`，图标缺失数为 0。
- 资料库实体扩展：components 177（Equinox/登陆艇/Amp/K-Drive/Ship Segment + 56 官方蓝图）、cosmetics 5,143（含 skins/护甲/纹章/幻纹/披饰/表情/Stencil/幻影装置）、currencies 6、consumables 10、railjack 156；catalog 新增 landingCraft 8 个登陆艇 + 4 个 Primary Kitgun 部件；crafting 目标 1,086 / 节点 2,660，components 79 个可制造目标带实体引用；drop-name 全局 EntityRef 已链接 4,327/4,425（97.8%），未链接降至 98。
- 商人/集团物品链接：去除 `(Hai-Luk)`、`(Hok)`、`(Old Man Suumbaat)`、`(Teasonai)` 等商人后缀匹配 catalog 物品（鱼叉/鱼饵/切割器/Exodia 等）；新增集团表情 144、披饰 296、Stencil 15、Simulacrum 15、ShipDecorations/装饰字典实体；数量前缀与 `*` 后缀支持（`10X Universal Medallions`、`1000X Ducats`、`Omni Forma*` 等）。
- 别名规则增强：`Mod (Frame/Weapon)` 括号后缀链接到对应 MOD（如 `Neutralizing Justice (Miter)` → 抵消正义（米特尔））；`x10`/`(x5)`/`2X` 等数量蓝图与宝石/合金/飞船/Archwing 蓝图链接到 components，并保留 quantity；`Skin/Syandana` 等外观与 operator 护甲接入 cosmetics。
- 已接入 WFNexus：`wfnexus-server` 的 catalog/codex/relics/library/crafting/riven/market/invigoration 旧模块已切换读取本快照分片并保留旧 API 契约，新增 `components/cosmetics/currencies/consumables/railjack` 扩展资料库 API 及离线包；Web、Mobile、Desktop、Harmony 均已接入。
- 修复遗物同名重复奖励（如 Meso D1 的两个 Forma 蓝图）被去重的问题；catalog 实体掉落保留 WFCD 原始来源并与官方掉落表合并。
