# WFNexus

WFNexus 是一个面向 Warframe 玩家的资料与工具项目。本仓库是 WFNexus 的**公开 Web 客户端 monorepo**，包含 Web 应用与公共 API 契约类型。

> WFNexus 的 API 服务端和移动端为独立私有项目，不在本仓库中。Web 端通过 `VITE_API_URL` 连接官方 API 服务。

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

Web 端主要功能包括世界状态、裂隙、圣装、法典、资料库、紫卡、铸造、规划与待办、社区、市场、消息、共建 Wiki、经验/签到等。账号、安全与管理员能力由 Web 端自行维护，不放入公共契约包。

## 本地开发

环境要求：Node.js `^22.18.0 || >=24.12.0`，pnpm 11（推荐与 `packageManager` 一致的版本）。

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local # 按需修改
pnpm dev
```

常用命令（在仓库根目录执行）：

```bash
pnpm dev          # 启动 Web 开发服务器
pnpm type-check   # Web 与 api-schema 类型检查
pnpm test         # 运行 Web 单元测试
pnpm lint         # 运行 oxlint 与 eslint
pnpm build        # 构建生产包
```

开发环境接口代理与更多配置见 [apps/web/README.md](apps/web/README.md)。

## 构建与部署

Web 端是纯静态 SPA，直接构建产物并交给 Nginx 托管，不依赖 Docker 或部署脚本：

```bash
pnpm install --frozen-lockfile
pnpm build        # 产物位于 apps/web/dist
```

`VITE_API_URL`、`VITE_SENTRY_DSN`、`VITE_ICP_NUMBER`、`VITE_PSB_NUMBER` 在构建时注入（可写入 `apps/web/.env.production`）；ICP 备案号默认显示“蜀ICP备17022112号-6”，公安备案号留空时隐藏。将 `apps/web/dist/` 的内容发布到服务器 `/var/www/wfnexus-web/`，应用 [deploy/nginx/wfnexus-web.conf](deploy/nginx/wfnexus-web.conf) 作为 Nginx 站点模板，按实际域名、证书路径与 API 地址调整后重载 Nginx。

## API 契约

`packages/api-schema` 只包含客户端请求所需的公共 TypeScript 类型，不含服务端内部权限、限流或敏感字段。其内容由私有服务端 `wfnexus-server/src/public-api/` 生成，请勿在本仓库手动修改生成文件；如需调整公共契约，请提交 Issue 说明。详见 [packages/api-schema/README.md](packages/api-schema/README.md)。

## 数据空间说明

规划计划、待办、收集进度、世界状态面板与循环自定义均按服务器资料空间（`global` / `cn`）区分存储；本地模式同样按资料空间隔离，登录后按服分别同步。当前实现进度与后续计划以 Issue/文档记录为准。

## 参与贡献

欢迎提交 Issue 和 Pull Request。提交前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

## 许可与声明

- 本仓库代码采用 [BSD-3-Clause](LICENSE) 许可。
- 商标、官方 Warframe 素材及第三方依赖的例外说明见 [NOTICE](NOTICE)、[apps/web/public/NOTICE.md](apps/web/public/NOTICE.md) 与 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- Warframe 及相关名称、标识与素材归 Digital Extremes Ltd. 所有；WFNexus 是非官方玩家项目，与 Digital Extremes 无隶属或背书关系。
