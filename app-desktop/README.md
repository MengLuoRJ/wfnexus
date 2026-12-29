<div align="center">
  <img src="./packages/desktop-main/buildResources/application_icon.png" width="120" alt="WFNexus" />
  <h1>战甲枢纽 · WFNexus Desktop</h1>
  <p>基于 Electron + 纯 Vite Monorepo 的 Warframe 桌面伴侣客户端</p>
  <p>中文 | <a href="./README.english.md">ENGLISH</a></p>
</div>

## 特性

- 完全独立的桌面界面：左侧导航（首页、世界状态、自定义面板、待办规划、裂隙与遗物、资料库、装配与攻略等；底部服务器/语言胶囊开关、带状态色的离线存储、通知订阅、个人中心），Nuxt UI 4 + Tailwind 4 + Tabler 图标，不复用 Web 页面；每个页面标题旁显示当前服务器与语言徽标。
- 主窗口 + 识图 HUD + 托盘常驻；关闭窗口默认保留在托盘，全局快捷键与通知继续工作。
- 世界状态按 Web 端布局：左侧二级导航，右侧详情；包含自定义面板、生态循环、突击/执刑官猎杀/深层与时光科研/沉沦之地/氏族每周倡议/钢铁之路、1999 日历、各据点赏金、商店与仲裁等；独立入口的裂隙与遗物（虚空裂隙 + 遗物表）；资料库（物品/MOD/资源/掉落/图鉴/浮印/调色板/称号），详情页遵循 Web 端全宽卡片设计。
- 与 Web 端共用 `app-web/public/codex` 与 `app-web/public/worldstate` 图标/图片资源：开发时由 Vite 中间件提供，打包时自动复制进桌面端产物，裂隙纪元图标、遗物图标、稀有度图标、伤害类型、派系/集团、循环与奖励图标等均可离线使用。
- 待办规划支持同时显示 / 标签页显示 / 仅显示待办 / 仅显示规划，并可跳转世界状态；铸造目标、材料刷取与库存；游客本机数据登录后自动合并。
- 裂罅计算器（区间、形态、等级、全部可用词条）。
- 识图助手：全局 `F5` 抓取游戏窗口，本地 OCR（随包模型、无二次下载），识别裂隙奖励并查询市场参考价，或解析裂罅卡词条；结果在独立 HUD 展示。
- 窗口匹配同时支持标题和进程名（内置 `Warframe`、`WF`、`星际战甲`，可自定义关键词）。
- 装配与攻略（配装浏览/编辑/发布、攻略、点赞、评论）、交易市场（WFNexus 市场、Warframe Market 订单、我的市场）。
- 账号登录（Bearer + 系统凭据库）、两步验证、签到与经验、会话与登录记录、密码修改。
- 订阅与通知：桌面设备注册（`desktop + local` 通道）、在线 SSE 系统通知、本地提醒排程、订阅管理与通知记录。
- 手动离线存储（下载公开数据包到 IndexedDB），默认关闭。
- 设置分通用 / 识图助手 / 数据与缓存三个标签页；系统版本显示为 Windows 11·x64 等易读格式；独立的法律与社区板块提供用户协议、隐私政策、官网、Discord、QQ 群入口及独立开发者声明。

## 工具链

- Node.js ≥ 26、pnpm 11
- Vite 8（Rolldown）：main / preload / renderer 三份独立 Vite 配置，不使用 electron-vite
- Electron 45（主进程/预加载/渲染进程）
- electron-builder 26 + electron-updater
- Vue 3 + Vue Router + Pinia + Vue Query + vue-i18n + Nuxt UI 4 + Tailwind CSS 4
- Vitest + oxlint + ESLint + oxfmt

## 目录

```text
packages/
  desktop-main/       Electron 主进程（窗口、托盘、设置、凭据、通知、识图截屏、更新）
  desktop-preload/    contextBridge 受控 API（window.wfnexus）
  desktop-renderer/   Vue 桌面界面、OCR Worker、路由与视图
  desktop-shared/     IPC 类型、错误码与纯函数
（API 契约类型共用仓库根 packages/api-schema）
```

## 开发

在 wfnexus 仓库根目录安装依赖后运行：

```bash
pnpm install
pnpm desktop:dev          # 开发模式（Vite dev server + Electron）
pnpm desktop:build        # 类型检查 + 三包生产构建
pnpm desktop:test         # main / preload / renderer 单元测试
pnpm desktop:lint         # oxlint + ESLint
pnpm desktop:format:check # 格式检查
```

也可以进入 `app-desktop/` 后运行 `pnpm dev`、`pnpm build` 等脚本。本地 API 默认 `http://localhost:3000`，Web 资源与验证/重置链接默认 `http://localhost:5173`；在 `app-desktop/` 下创建 `.env.local` 或设置环境变量 `VITE_API_URL` / `VITE_WEB_URL` 覆盖（见 `app-desktop/.env.example`）。生产默认 `https://api.wfnexus.net` 与 `https://wfnexus.net`。

服务端需要允许桌面来源 `app://localhost`（CORS 与 Better Auth 可信来源），并允许 `platform=desktop, channel=local` 的通知设备注册。对应改动已提交到 `wfnexus-server`。

## 打包

```bash
pnpm desktop:build:app      # 未封装目录 app-desktop/release/<version>/win-unpacked
pnpm desktop:release        # NSIS 安装包 + Windows 便携版（当前平台）
```

当前 Windows 0.1.0 实测：

- `WFNexus_0.1.0_win_setup.exe`：约 129 MB
- `WFNexus_0.1.0_win_portable.exe`：约 119 MB（数据默认写入程序旁的 `data/`）
- 已安装/解包目录：约 361 MB（Electron 运行时 + 51 MB `app.asar`，其中含 16 MB 随包 OCR 模型与 15 MB ONNX WASM）

macOS（DMG/zip）与 Linux（AppImage/deb/rpm）目标已在 electron-builder 配置中声明，但当前环境只实际构建并验证了 Windows。

## 便携模式

- 设置环境变量 `PORTABLE_EXECUTABLE_DIR`（便携 exe 自动设置）或 在 exe 同目录放置 `portable.flag`，数据写入 `<exe 目录>/data`。
- 也可用 `WFNEXUS_DATA_DIR` 指定数据目录。
- 便携版不提供应用内自动更新，请手动替换程序并保留 `data/`。

## 已知边界

- 完全退出应用后不会收到系统通知（记录仍在服务端，下次启动同步）；请保持托盘常驻。
- 应用内更新需要发布端提供签名清单，当前发布地址为占位配置；便携版为手动更新。
- 识图价格来自 WFNexus 市场；未登录时不会回退到 Warframe Market（仅登录后在国际服回退），WFNexus 市场无挂单的物品显示“暂无价格”。
- 裂罅识别目前解析武器、等级、极性与词条数值；完整伤害评分/配装未接入识图 HUD（裂罅计算器本身提供区间计算）。
- 离线存储目前提供数据包下载、状态与清理；页面级离线回退尚未接入。
- 订阅编辑器提供与 Web 端一致的可视化表单（13 种订阅类型、标签选择、提醒时间、设备与时区），不再需要手动编写参数 JSON。
- 签名（Windows 代码签名、macOS Developer ID + 公证）与真实推送凭据不在当前仓库内。
