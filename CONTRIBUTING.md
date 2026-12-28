# 参与贡献

感谢你愿意帮助改进 WFNexus！无论是报告问题、改进文档、修复缺陷还是提出新功能想法，都欢迎参与。

## 开始之前

- 请先阅读 [行为准则](CODE_OF_CONDUCT.md) 和 [安全政策](SECURITY.md)。
- 提交大改动前，建议先开 Issue 描述动机、方案与影响范围，避免重复工作。
- 不要在 Issue、PR、提交记录或截图中包含生产环境密钥、`.env` 内容、真实服务器信息、个人数据或本地测试凭据。
- 本项目是公开的 Web 与桌面端客户端仓库；API 服务端与移动端源码为私有项目。请基于仓库内的代码和文档工作，不要依赖未公开内部接口或私密资料。

## 开发环境

环境要求：

- Node.js `^22.18.0 || >=24.12.0`
- pnpm 11（仓库根目录 `packageManager` 已锁定版本）

```bash
pnpm install
pnpm dev            # Web 端
pnpm desktop:dev    # 桌面端（需要 Node.js ≥ 26）
```

提交前请运行：

```bash
pnpm type-check
pnpm lint
pnpm test
pnpm build
pnpm desktop:typecheck
pnpm desktop:lint
pnpm desktop:test
pnpm desktop:format:check
pnpm desktop:build
```

桌面端（`desktop-app/`）使用 Electron 45 + 纯 Vite 三包配置，脚本与打包说明见 `desktop-app/docs/building.md`。

如果改动涉及界面或交互，请在 PR 描述中附上截图或录屏，并说明测试过的语言（zh-CN / en-US / zh-Hans）与视口。

## 分支与提交

- 从 `main` 创建主题分支，PR 面向 `main`。
- 保持提交聚焦、可回滚；提交信息建议采用 Conventional Commits 风格（如 `feat(web): ...`、`fix(web): ...`、`docs: ...`）。
- 请勿将格式化无关文件或无关 WIP 混入同一个 PR。
- 本仓库不提交 lockfile 之外的构建产物、`node_modules`、本地环境文件或 `dist/`。

## 关于 API 契约

`packages/api-schema/src/` 由私有服务端仓库的公共契约源生成，**不要手动编辑**。Web 端 `web-app/src/api/` 中账号、认证、安全与管理员能力保持本地维护。

- 如果发现契约类型与运行时不一致，请开 Issue 描述请求/响应及复现步骤，由维护者从服务端更新并重新导出。
- 新增或修改公共契约时，维护者需确保不暴露权限、限流、token、密码哈希等内部或敏感字段。

## 本地模式与资料空间

本地数据按服务器资料空间（`global` / `cn`）隔离，登录后按服同步。测试相关改动时，请同时检查未登录本地模式、登录后同步，以及切换服务器资料空间时的行为。

## 许可

提交贡献即表示你同意以本仓库的 BSD-3-Clause 许可发布你的贡献，并保证你有权提交相关内容。

- 请勿提交来自第三方的受版权保护素材（尤其是游戏官方图片、图标、音频等），除非符合 Warframe Content Policy 且放在既有命名空间并补充说明。
- 自行绘制的占位图或未授权素材不符合项目素材规范，请复用已有官方素材或使用纯代码/文本布局。
- WFNexus 名称与标识属于项目品牌，不得用于暗示官方背书。

## 评审

维护者会尽量及时查看每个 PR，并可能要求补充测试、文档或截图。涉及安全、隐私、账户权限、数据空间同步或部署配置的改动会重点审查。
