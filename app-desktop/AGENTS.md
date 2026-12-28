# AGENTS.md

WFNexus Desktop (战甲枢纽桌面端) 开发规范。架构与命令见 `docs/architecture.md`、`docs/building.md`。

## 技术基线

- Node.js 26、pnpm 11、Vite 8（Rolldown）、Electron 45、electron-builder 26。
- main / preload / renderer 使用各自独立的 Vite 配置，不使用 electron-vite。开发由 `scripts/dev-watch.ts` 编排。
- 渲染层：Vue 3（`<script setup lang="ts">`）+ Vue Router（hash history）+ Pinia + Vue Query + vue-i18n + Nuxt UI 4 + Tailwind 4。图标只用构建时打包的 Tabler，不发起运行时 Iconify 请求。
- 质量工具：Vitest、oxlint、ESLint、oxfmt。`app-desktop/` 集中维护桌面端配置与依赖，各包通过 `workspace:*` 互相引用，lockfile 由 wfnexus 根目录统一管理。

## 包边界

- `packages/desktop-main`：生命周期、窗口、托盘、协议、设置、凭据、通知 SSE、截屏与热键、更新、日志与 IPC handler。不写页面状态。
- `packages/desktop-preload`：仅通过 `contextBridge` 暴露 `window.wfnexus` 的明确方法；不暴露任意 channel、`ipcRenderer` 或原始 Electron 事件。
- `packages/desktop-renderer`：唯一 UI 入口，负责页面、路由、Pinia、HTTP API、IPC 适配、OCR Worker 与 HUD。不得直接访问 Node/Electron。
- `packages/desktop-shared`：IPC DTO、错误码与纯函数；不依赖 Electron、Node 文件系统或 Vue。
- 仓库根 `packages/api-schema`：Web 与桌面端共用的只读 API 类型，由私有服务端公共契约生成，不手改。

运行包之间不互相导入源码。跨进程只走 IPC；共享契约从 `@wfnexus/desktop-shared/*` 导入；远程 API 与 IPC 分开封装（`src/api` vs `src/ipcs`）。

## IPC 与安全

- channel 命名 `domain:action`；返回统一 `IpcResult<T>`；失败只走 `{ ok: false, error }`。
- main 校验来源窗口、frame 与 URL（`src/utils/ipc-source.ts`）；preload 校验返回值；renderer 在 `src/ipcs` 统一包装，事件订阅返回取消函数。
- 渲染层通过 `app://localhost` 加载；生产 CSP 应用于所有响应。当前 SQL 为本地 OCR Worker 放开了 `'unsafe-eval'`（OpenCV.js 需要），不要进一步放宽 `connect-src` 或允许远程脚本。
- 登录使用 Better Auth Bearer 会话；Token 由 main 的 `safeStorage` 加密保存，不写入日志或 localStorage（离线缓存用户资料除外）。验证/重置链接跳到 Web 站点。
- 请求头固定 `X-WFN-Client: app-desktop`；服务端据此启用 2FA body 桥接与桌面统计。

## 识图助手

- 截屏只在用户触发热键/按钮时发生；不注入游戏、不读游戏内存、不自动点击。
- 窗口匹配逻辑在 `desktop-main/src/modules/assistant/matching.ts`（纯函数，单测覆盖）。同时匹配进程名和窗口标题；存在进程信息时不凭标题选中只有标题含关键词的浏览器窗口。
- OCR 在渲染进程的 Web Worker 中运行，模型与 ONNX WASM 随包提供，不二次下载。截图默认不落盘、不上传；`WFNEXUS_DEBUG_CAPTURE=1` 仅用于本地调试。
- 奖励匹配在 `desktop-renderer/src/lib/assistant.ts`：分词处理中英粘连与「系统蓝图」类连写，按行生成候选短语并缓存市场搜索。
- 捕获帧限制在 1920×1080 以内以控制 OCR 延迟；HUD 是仅用于展示识别结果的独立无边框窗口。

## 验证

在 wfnexus 仓库根目录提交前运行：`pnpm desktop:typecheck`、`pnpm desktop:lint`、`pnpm desktop:test`、`pnpm desktop:format:check`。打包相关改动再运行 `MODE=production pnpm desktop:build:app` 或 `pnpm desktop:release`（Windows）。真实 Electron 冒烟不可用单测替代，尤其是 IPC 来源校验、热键、截屏、HUD 与托盘。
