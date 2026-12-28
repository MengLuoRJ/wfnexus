<div align="center">
  <a href="https://wfnexus.net" target="_blank">
    <img src="./app-web/public/wfnexus-mark.svg" width="128" alt="WFNexus">
  </a>
  <h1>战甲枢纽</h1>
  <p>面向 Warframe 玩家的资料与工具枢纽</p>
  <p>
    中文 | <a href="./README.english.md">ENGLISH</a>
  </p>
</div>

<div align="center">
  <img alt="GitHub package.json version" src="https://img.shields.io/github/package-json/v/MengLuoRJ/wfnexus">
  <img alt="GitHub commit activity" src="https://img.shields.io/github/commit-activity/m/MengLuoRJ/wfnexus">
  <img alt="License" src="https://img.shields.io/github/license/MengLuoRJ/wfnexus">
</div>

<div align="center">
  <img alt="Vue 3" src="https://img.shields.io/badge/Vue-3-42b883">
  <img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646cff">
  <img alt="TypeScript 6" src="https://img.shields.io/badge/TypeScript-6-3178c6">
</div>

## 战甲枢纽

WFNexus（战甲枢纽）是一个面向 Warframe 玩家的资料与工具项目，包含 Web 端（`app-web`）与桌面端（`app-desktop`）。

🌐 [官方网站](https://wfnexus.net)

## 主要功能

- **世界状态**：查看实时世界状态、周期事件、裂隙、圣装遗物与 1999 日历。
- **资料库与图鉴**：军械库、物品、MOD、资源、法典、幻纹、调色板、称号与掉落来源查询。
- **工具与规划**：紫卡计算器、铸造与材料规划、待办规划、收集进度与个人资料空间。
- **玩家内容**：配装模拟与分享、攻略、评价、举报、消息中心与共建 Wiki。
- **交易市场**：WFNexus 玩家订单、信誉评价与 Warframe Market 行情查询。
- **账号与安全**：邮箱验证、双因素认证、设备管理、登录历史、个人中心与管理员后台。
- **多语言与服务器资料空间**：支持国际服中文、国际服英文、国服中文，并按 `global` / `cn` 隔离本地与账号数据。
- **响应式与离线能力**：适配桌面与移动浏览器的响应式界面，内置 PWA 图标与站点清单。
- **桌面客户端（app-desktop）**：基于 Electron + 纯 Vite Monorepo 的独立桌面界面，支持系统通知/托盘、全局 F5 识图（本地 OCR、裂隙奖励查价、裂罅解析）、自定义面板、离线存储与便携模式；游戏图标与图片直接复用 `app-web/public` 资源。

## 问题反馈与交流

- WFNexus QQ 交流群：[1127289916](https://qm.qq.com/cgi-bin/qm/qr?k=ompMGdocRdUcn8_kZoj5U047_mVcPuer&jump_from=webapi&authKey=KTYqzWHV87iNOZHbN+2kmuNR2rU2XiGZhQy1hdTxasr06y7Y3CMxQAJLadDVTRZQ)
- WFNexus Discord Server：https://discord.gg/C5Xd7waJ3Z
- 联系邮箱：support@wfnexus.net

## 快速开始

环境要求：

- Node.js `^22.18.0 || >=24.12.0`
- pnpm 11（推荐与根目录 `packageManager` 一致的版本）

```bash
pnpm install
cp app-web/.env.example app-web/.env.local # Web 端环境变量，按需修改
pnpm dev                                   # 启动 Web 端开发服务器
```

Web 开发服务器默认运行在 `http://localhost:5173`，并将 `/api` 代理到 `http://localhost:3000`（可通过 `VITE_DEV_PROXY_TARGET` 覆盖）。

桌面端需要 Node.js ≥ 26 与 PowerShell/Electron 构建环境（Windows），在仓库根目录运行：

```bash
cp app-desktop/.env.example app-desktop/.env.local # 可选：本地联调配置
pnpm desktop:dev       # Vite dev server + 主进程/预加载监听 + Electron
pnpm desktop:build     # 桌面端类型检查与三包构建
pnpm desktop:release   # 当前平台安装包（Windows NSIS + 便携版）
```

桌面端详细说明见 [app-desktop/docs/architecture.md](app-desktop/docs/architecture.md) 与 [app-desktop/docs/building.md](app-desktop/docs/building.md)。

常用命令（在仓库根目录执行）：

```bash
pnpm dev                  # 启动 Web 开发服务器
pnpm type-check           # Web 与 api-schema 类型检查
pnpm test                 # 运行 Web 单元测试
pnpm lint                 # 运行 Web oxlint 与 eslint
pnpm build                # 构建 Web 生产包
pnpm desktop:typecheck    # 桌面端类型检查
pnpm desktop:test         # 桌面端单元测试
pnpm desktop:lint         # 桌面端 oxlint + eslint
pnpm desktop:format:check # 桌面端格式检查
pnpm type-check:all       # Web + 桌面端类型检查
pnpm test:all             # Web + 桌面端测试
```

## 仓库结构

```text
wfnexus/
├─ app-web/          # Web 端（Vue 3 + Vite + Nuxt UI 4）
├─ app-desktop/      # Electron 桌面端
│  ├─ packages/desktop-main / desktop-preload / desktop-renderer / desktop-shared
│  ├─ scripts/       # dev-watch、版本同步、Electron vendored targets
│  └─ docs/
├─ packages/         # 公共包：api-schema、gamedata-codex、riven-engine
├─ patches/          # pnpm patch（js-clipper UTF-8 修复）
├─ deploy/           # Nginx 配置模板
└─ docs/             # 公共文档
```

环境变量、接口代理与更多配置见 [app-web/README.md](app-web/README.md)。

## 国际化与本地化

界面文案位于 `app-web/src/i18n/messages/`，同时支持三个语言代码：

| 语言代码 | 语言 | 适用资料空间 |
| --- | --- | --- |
| `zh-CN` | 简体中文 | 国际服 |
| `en-US` | English | 国际服 |
| `zh-Hans` | 简体中文 | 国服 |

欢迎通过 Pull Request 改进翻译或补充缺失文案。

## 数据空间说明

规划计划、待办、收集进度、世界状态面板与循环自定义均按服务器资料空间（`global` / `cn`）区分存储；本地模式同样按资料空间隔离，登录后按服分别同步。当前实现进度与后续计划以 Issue/文档记录为准。

## API 契约

`packages/api-schema` 只包含客户端请求所需的公共 TypeScript 类型，不含服务端内部权限、限流或敏感字段。其内容由 WFNexus API 服务端生成导出，请勿在本仓库手动修改生成文件；如需调整公共契约，请提交 Issue 说明。详见 [packages/api-schema/README.md](packages/api-schema/README.md)。

## 参与贡献

欢迎提交 Issue 和 Pull Request。提交前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

更多公开文档见 [docs/README.md](docs/README.md)。

## 开源许可与声明

- 本仓库代码采用 [BSD-3-Clause](LICENSE) 许可。
- 商标、官方 Warframe 素材及第三方依赖的例外说明见 [NOTICE](NOTICE)、[app-web/public/NOTICE.md](app-web/public/NOTICE.md) 与 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- Warframe 及相关名称、标识与素材归 Digital Extremes Ltd. 所有；WFNexus 是非官方玩家项目，与 Digital Extremes 无隶属或背书关系。
