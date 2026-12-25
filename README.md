<div align="center">
  <a href="https://wfnexus.net" target="_blank">
    <img src="./apps/web/public/wfnexus-mark.svg" width="128" alt="WFNexus">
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

WFNexus（战甲枢纽）是一个面向 Warframe 玩家的资料与工具项目。本仓库是 WFNexus 的**公开 Web 客户端 monorepo**，包含 Web 应用与公共 API 契约类型。

> WFNexus 的 API 服务端和移动端为独立私有项目，不在本仓库中。Web 端通过 `VITE_API_URL` 连接官方 API 服务。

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

## 快速开始

环境要求：

- Node.js `^22.18.0 || >=24.12.0`
- pnpm 11（推荐与根目录 `packageManager` 一致的版本）

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local # 按需修改
pnpm dev
```

开发服务器默认运行在 `http://localhost:5173`，并将 `/api` 代理到 `http://localhost:3000`（可通过 `VITE_DEV_PROXY_TARGET` 覆盖）。

常用命令（在仓库根目录执行）：

```bash
pnpm dev          # 启动 Web 开发服务器
pnpm type-check   # Web 与 api-schema 类型检查
pnpm test         # 运行 Web 单元测试
pnpm lint         # 运行 oxlint 与 eslint
pnpm build        # 构建生产包
```

环境变量、接口代理与更多配置见 [apps/web/README.md](apps/web/README.md)。

## 构建与部署

Web 端是纯静态 SPA，直接构建产物并交给 Nginx 托管，不依赖 Docker 或部署脚本：

```bash
pnpm install --frozen-lockfile
pnpm build        # 产物位于 apps/web/dist
```

生产环境变量在构建时注入，可写入 `apps/web/.env.production`：

| 变量 | 说明 |
| --- | --- |
| `VITE_API_URL` | WFNexus API 地址，例如 `https://api.wfnexus.net` |
| `VITE_SENTRY_DSN` | Web 前端 Sentry DSN，留空则关闭错误上报 |
| `VITE_ICP_NUMBER` | 页脚展示的 ICP 备案号，留空则隐藏 |
| `VITE_PSB_NUMBER` | 页脚展示的公安备案号，留空则隐藏 |

将 `apps/web/dist/` 的内容发布到服务器 `/var/www/wfnexus-web/`，应用 [deploy/nginx/wfnexus-web.conf](deploy/nginx/wfnexus-web.conf) 作为 Nginx 站点模板，按实际域名、证书路径与 API 地址调整后重载 Nginx。

## 仓库结构

```text
.
├── apps/
│   └── web/                 # Vue 3 + Vite + Nuxt UI Web 客户端
├── packages/
│   └── api-schema/          # 客户端公共 API 契约类型（仅类型，由服务端生成导出）
├── deploy/                  # Nginx 站点配置（Web 静态站点）
├── docs/                    # 公开架构与开发文档
├── LICENSE                  # BSD-3-Clause
├── NOTICE                   # 品牌与游戏素材例外说明
└── THIRD_PARTY_NOTICES.md   # 第三方依赖许可摘要
```

## 国际化与本地化

界面文案位于 `apps/web/src/i18n/messages/`，同时支持三个语言代码：

| 语言代码 | 语言 | 适用资料空间 |
| --- | --- | --- |
| `zh-CN` | 简体中文 | 国际服 |
| `en-US` | English | 国际服 |
| `zh-Hans` | 简体中文 | 国服 |

欢迎通过 Pull Request 改进翻译或补充缺失文案。

## 数据空间说明

规划计划、待办、收集进度、世界状态面板与循环自定义均按服务器资料空间（`global` / `cn`）区分存储；本地模式同样按资料空间隔离，登录后按服分别同步。当前实现进度与后续计划以 Issue/文档记录为准。

## API 契约

`packages/api-schema` 只包含客户端请求所需的公共 TypeScript 类型，不含服务端内部权限、限流或敏感字段。其内容由私有服务端 `wfnexus-server/src/public-api/` 生成，请勿在本仓库手动修改生成文件；如需调整公共契约，请提交 Issue 说明。详见 [packages/api-schema/README.md](packages/api-schema/README.md)。

## 问题反馈与交流

- WFNexus QQ 交流群：[1127289916](https://qm.qq.com/cgi-bin/qm/qr?k=ompMGdocRdUcn8_kZoj5U047_mVcPuer&jump_from=webapi&authKey=KTYqzWHV87iNOZHbN+2kmuNR2rU2XiGZhQy1hdTxasr06y7Y3CMxQAJLadDVTRZQ)
- WFNexus Discord Server：https://discord.gg/C5Xd7waJ3Z
- 联系邮箱：support@wfnexus.net

## 参与贡献

欢迎提交 Issue 和 Pull Request。提交前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

更多公开文档见 [docs/README.md](docs/README.md)。

## 开源许可与声明

- 本仓库代码采用 [BSD-3-Clause](LICENSE) 许可。
- 商标、官方 Warframe 素材及第三方依赖的例外说明见 [NOTICE](NOTICE)、[apps/web/public/NOTICE.md](apps/web/public/NOTICE.md) 与 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- Warframe 及相关名称、标识与素材归 Digital Extremes Ltd. 所有；WFNexus 是非官方玩家项目，与 Digital Extremes 无隶属或背书关系。
