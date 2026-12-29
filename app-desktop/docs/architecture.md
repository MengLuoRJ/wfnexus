# 架构说明

## 技术选型

Electron 45 + Vite 8（Rolldown）+ Vue 3 + Nuxt UI 4，Monorepo 组织。选择 Electron 的核心原因是三端渲染一致（自带 Chromium）、成熟的系统能力 API，以及可以继续使用与 Web 相同的 Nuxt UI 组件和 Tabler 图标；代价是安装包与运行时体积明显大于 Tauri/系统 WebView 方案。

| 包                 | 构建方式                   | 产物                                                    |
| ------------------ | -------------------------- | ------------------------------------------------------- |
| `desktop-main`     | Vite SSR/lib，ESM          | `dist/index.js`                                         |
| `desktop-preload`  | Vite SSR/lib，单文件 CJS   | `dist/index.cjs`                                        |
| `desktop-renderer` | Vite SPA + `@nuxt/ui/vite` | `dist/index.html`、`dist/assets/*`、`dist/models/ocr/*` |
| `desktop-shared`   | 仅 TypeScript 源码导出     | `src/*.ts`                                              |

根 `scripts/dev-watch.ts` 启动 renderer 开发服务器，监听 main/preload 构建；main 变化重启 Electron，preload 变化刷新页面。`scripts/update-electron-vendors.js` 在 postinstall 时用真实 Electron 版本生成 Node/Chrome 构建目标。

## 进程与窗口

```text
Main
  ├─ 应用生命周期、单实例、自定义标题栏 overlay、托盘
  ├─ app://localhost 协议（CSP、路径与 MIME 校验）
  ├─ settings（electron-store + zod） / auth（safeStorage）
  ├─ 全局快捷键 + desktopCapturer 截屏 + PowerShell/wmctrl 进程映射
  ├─ 通知：SSE 长连接、Electron Notification、本地定时提醒
  ├─ updater（electron-updater）
  └─ IPC handler（参数/来源校验、IpcResult）

Preload（window.wfnexus）
  └─ app / window / settings / auth / notifications / assistant / updater

Renderer（主窗口，hash 路由）
  ├─ AppLayout：侧栏 + 标题栏 + 更新条 + 通知桥接 + 识图桥接
  ├─ 页面：首页、世界状态、待办规划、裂隙与遗物、资料库、玩家社区、裂罅、识图助手、市场、订阅、账户、设置、登录
  └─ Web Worker：@gutenye OCR + onnxruntime-web(WASM)，随包模型

HUD（独立 BrowserWindow，同一渲染包 #/hud）
  └─ 无边框、透明、置顶、不抢焦点，只展示最近一次识图结果
```

主窗口关闭（`closeToTray=true`）只隐藏；`before-quit` 才清理快捷键、SSE、定时器和托盘。单实例锁保证第二次启动只聚焦已有窗口。

## 主窗口单栏布局

- 左侧栏（192px，可折叠 64px）：顶部品牌区 + 首页；中段业务入口（世界状态、自定义面板、待办规划、裂隙与遗物、资料库、装配与攻略、裂罅计算、交易市场、识图助手）；底部工具区（服务器与语言的胶囊分段开关、带状态色的离线存储、通知订阅、个人中心）；最底为折叠按钮。
- 内容区顶部为 40px 标题栏：前进/后退、当前页面标题、快速识图按钮（显示当前快捷键）、设置入口。
- 各业务页使用 PageHeader 在主标题旁展示当前服务器与语言徽标；`/worldstate` 与 `/fissures-relics` 为独立入口，后者内部再分虚空裂隙/遗物表；旧的 `/live`、`/fissures`、`/relics` 自动重定向。`/worldstate` 采用 Web 端左右布局：左侧二级导航（自定义面板、周期/每日/每周、日历、各据点赏金、商店、仲裁、电波、警报与入侵、活动、行动、其他），右侧详情；`/custom-panels` 独立承载同一套可勾选的自定义面板（按服务器保存在 localStorage）。
- 资料库顶部提供跨物品/MOD/资源/掉落/图鉴/浮印/调色板/称号的全局搜索，结果可直接跳转到对应详情；资料库详情遵循 Web 端设计：进入详情后隐藏列表，以全宽 UCard 卡片页展示（返回列表按钮、标题卡、属性/描述/效果/队伍/掉落等），MOD 使用卡片样式，称号提供效果预览，浮印展示获取方式，调色板提供 5×18 色卡网格与颜色反查。
- 待办规划支持同时显示/标签页显示/仅显示待办/仅显示规划（localStorage `wfnexus.planningDisplayMode`），规划区整合铸造计划与材料刷取，并提供打开世界状态入口。
- 设置页分通用/识图助手/数据与缓存三个标签页；关于区显示客户端版本、便携模式、易读系统版本（如 Windows 11 (Build 26300) · x64）和更新状态，不显示 API 地址；独立法律与社区板块提供用户协议、隐私政策、官网、Discord、QQ 群与独立开发者声明。
- 桌面端与 Web 端共用 `app-web/public/codex`、`app-web/public/worldstate` 图标与图片：开发时由 renderer Vite 中间件提供，构建时复制进 `desktop-renderer/dist`；`http.ts` 保留 `/codex/`、`/worldstate/` 相对路径以便 app:// 与离线环境加载，只将其他相对图片路径改写为 `WEB_APP_URL`。

## 数据流

- 远程 API 走 `desktop-renderer/src/api/http.ts` 的 Axios 实例：自动附加 Bearer、`X-WFN-Client`；`/codex/` 与 `/worldstate/` 资源使用随包本地资源，其余相对图片路径改写为 Web 资源地址（`WEB_APP_URL`）。
- 服务端状态使用 `@tanstack/vue-query`；客户端偏好/会话/通知/游客计划使用 Pinia setup stores。
- 偏好（服务器、语言、主题）同时缓存到 localStorage 并同步到 main 的 settings；main 为唯一持久化事实来源，外部变更通过 `settings:changed` 广播。
- 游客待办/铸造/材料/库存以 `wfnexus.guest*.v1.<realm>` 保存在 localStorage，登录后自动调用 merge 接口并清空本机数据。
- 离线存储通过 `/api/v1/offline/manifest` 与 `/packs/:id` 将数据包写入 IndexedDB `wfnexus-desktop-offline`；当前仅完成下载/状态/清理。

## 通知

- 桌面设备以 `platform: 'desktop', channel: 'local'` 注册到 `/api/v1/notification-devices`，`deviceKey` 持久化在 localStorage。
- main 保持 `/api/v1/notifications/stream?realm=` 的 SSE 连接（Bearer），收到事件后转发给渲染层更新记录与未读；仅当事件的 `data.deviceIds` 包含当前桌面设备时，才显示 Electron 系统通知和页内 Toast。点击系统通知会恢复/聚焦主窗口并跳转 `link`。
- 可预测提醒由渲染层拉取 `/api/v1/notifications/local-schedule` 后交给 main `replaceSchedule` 定时展示；仅在进程存活期间有效。
- 窗口隐藏到托盘时保持后台节流关闭（`backgroundThrottling: false`）。

## 识图助手

1. 全局热键（默认 F5）或界面/托盘按钮触发 `assistant:trigger`。
2. main 用 `desktopCapturer.getSources({ types: ['window', 'screen'] })` 抓帧，缩放到不超过 1920×1080；通过 Windows PowerShell（`Get-Process MainWindowHandle`）或 Linux `wmctrl` + `/proc` 获取窗口→进程映射。
3. 匹配关键词：内置 `Warframe`/`WF`/`星际战甲`/`Warframe.x64` 与用户自定义关键词（逗号分隔）；同时比标题与进程名；有进程信息时不凭标题选中浏览器窗口；无匹配回退到主显示器（Wayland portal 只返回一个窗口时直接使用）。
4. 主进程把 PNG data URL 通过 `assistant:capture` 发给主窗口渲染层；渲染层 Web Worker 解码、运行 PP-OCRv4 检测+识别模型（随包，位于 `dist/models/ocr`）。
5. 场景判断：奖励包含 Prime/蓝图/Forma/部件等关键词；裂罅卡包含 `+/-` 词条或「裂罅/Riven」。奖励按行分词（拆分中英粘连与「系统蓝图」），生成候选短语搜索 WFNexus 市场、计算名称相似度、去重并最多返回 4 个匹配；已登录国际服且 WFNexus 无挂单时回退 Warframe Market 订单摘要。裂罅解析武器（对照 `/riven/options`）、等级、极性与词条数值。
6. 结果通过 `assistant:present` 交给 main，HUD 窗口展示；`assistant:open-detail` 切回主窗口的识图助手页查看 OCR 文本与历史。

## 生产配置

- 打包后 renderer 从 `app://localhost/index.html` 加载；CSP 允许 `'self'`、WASM、`'unsafe-eval'`（OpenCV.js），图片允许 https 与 data/blob，连接仅允许自身与 API origin。
- 生产 API 默认 `https://api.wfnexus.net`，Web 资源/链接默认 `https://wfnexus.net`；可在构建时通过 `VITE_API_URL` / `VITE_WEB_URL` 覆盖（本地联调需同时覆盖二者）。
- `app://localhost` 是标准、安全、支持 fetch/CORS 的自定义协议；服务端 CORS 与 Better Auth 可信来源必须包含它。
