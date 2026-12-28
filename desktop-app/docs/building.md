# 构建与发布

## 环境

- Node.js ≥ 26、pnpm 11、Git。
- Windows 构建需要 PowerShell（识图进程匹配在运行时调用）；Linux 额外需要 `wmctrl`（可选，缺失时退回标题匹配）、`fpm`/`rpmbuild` 等 electron-builder 目标工具；macOS 需要 Xcode Command Line Tools 与签名/公证凭据。

## 命令

```bash
pnpm install
pnpm desktop:dev                    # 开发模式（Vite dev server + Electron）
pnpm desktop:build                  # 类型检查 + 三包构建
pnpm desktop:test                   # main 5 项 + preload 4 项 + renderer 6 项
pnpm desktop:lint
pnpm desktop:format:check
pnpm desktop:build:app              # 当前平台未封装目录
pnpm desktop:release                # 当前平台安装包 + Windows 便携版
```

在 `desktop-app/` 内也可以直接使用 `pnpm dev`、`pnpm build`、`pnpm test` 等脚本。

## 本地联调

1. 启动 `wfnexus-server`（`pnpm dev`，默认 3000）与 Web（`pnpm dev`，默认 5173，用于验证/重置链接）。
2. 在 `desktop-app/` 下创建 `.env.local`（或构建时设置环境变量）：

```dotenv
VITE_API_URL=http://localhost:3000
VITE_WEB_URL=http://localhost:5173
```

3. 在仓库根运行 `pnpm desktop:dev`（或在 `desktop-app/` 内运行 `pnpm dev`）。
4. 服务端 `.env` 的 `CORS_ORIGINS` 必须包含 `app://localhost`（`src/env.ts` 默认值已包含）。本地测试账号可在 Mailpit 完成邮箱验证。
5. 若手动分离启动：渲染进程 Vite 建议监听 `127.0.0.1:5173`（`--host 127.0.0.1`），主进程/预加载构建时设置 `VITE_DEV_SERVER_URL=http://127.0.0.1:5173`，再在 `desktop-app/` 内运行 `pnpm exec electron .`；主进程据此加载 Vite 页面并启用开发 API/SSE 调试日志。生产构建不要设置该变量。

生产构建不要设置上述本地地址；默认使用 `https://api.wfnexus.net` 与 `https://wfnexus.net`。

## 打包结构

- electron-builder 从 `packages/desktop-main` 运行，`package.json` 入口为 `dist/index.js`，`app.asar` 内布局：
  - `dist/`（主进程）
  - `packages/desktop-preload/dist/index.cjs`
  - `packages/desktop-renderer/dist/`（含 `models/ocr/*.onnx`、`ppocr_keys_v1.txt`、`assets/ort-wasm-simd-threaded-*.wasm`）
  - `THIRD-PARTY-NOTICES.md`
- 额外资源：`tray.png`、`icon.png` 复制到 `resources/`。
- 生产关闭 sourcemap；`electronLanguages` 仅保留 `zh-CN`/`en-US`；`compression: maximum`。
- 配置目标：Windows NSIS + portable；macOS DMG + zip（arm64/x64）；Linux AppImage/deb/rpm。当前仅在 Windows 实际验证。

## 数据目录

- 便携模式（`PORTABLE_EXECUTABLE_DIR` 或 exe 同级 `portable.flag`）：`<exe 目录>/data`。
- `WFNEXUS_DATA_DIR` 显式覆盖：任意目录。
- 安装版：`%APPDATA%/WFNexus`（Windows）、`~/Library/Application Support/WFNexus`（macOS）、`~/.config/WFNexus`（Linux）。
- 目录内包含 Electron 用户数据、`settings.json`、`auth.bin.json`（safeStorage 密文）、`logs/main.log`。便携版 `data/` 不会随程序更新删除；卸载安装版也不会删除用户数据（`deleteAppDataOnUninstall=false`）。

## 实测（Windows x64，0.1.0）

- NSIS 安装包：约 129 MB
- 便携版：约 119 MB
- `win-unpacked`：361 MB；`resources/app.asar` 51 MB
- 语言包：`en-US.pak`、`zh-CN.pak` 两个
- 生产包冒烟：启动加载 `app://localhost/index.html`；识图模型与 WASM 均来自包内资源（无下载）
- 开发构建联调：登录、桌面设备注册、测试通知和 HUD 识图已通过真实 Electron 实例验证

## 发布清单（尚未完成）

- Windows 代码签名（OV/EV 证书）以避免 SmartScreen 警告。
- macOS Developer ID 签名 + notarization；当前 `mac.identity=null`、`notarize=false` 仅用于内部未签名构建。
- 更新发布：`electron-builder.json` 中 generic feed 为占位地址，需要部署 `latest.yml` 与安装包并配置真实 HTTPS 地址；便携版只支持手动更新。
- 服务端部署桌面改动（CORS `app://localhost`、`X-WFN-Client: app-desktop` 统计映射、`desktop/local` 设备通道）。
- 真实 Warframe 游戏画面下的 OCR 识别率与延迟回归（当前使用合成奖励界面与桌面截屏验证）。
