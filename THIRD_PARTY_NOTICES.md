# 第三方依赖许可摘要

本仓库使用的主要第三方依赖如下。完整许可证文本以各依赖发布包中附带的 `LICENSE` 为准。

## 运行时依赖（web-app）

| 依赖 | 许可证 |
| --- | --- |
| `@nuxt/ui` | MIT |
| `@sentry/vue` | MIT |
| `@tanstack/vue-query` | MIT |
| `@unhead/vue` | MIT |
| `@vueuse/motion` | MIT |
| `axios` | MIT |
| `better-auth` | MIT |
| `dompurify` | `(MPL-2.0 OR Apache-2.0)` |
| `marked` | MIT |
| `motion-v` | MIT |
| `pinia` | MIT |
| `qrcode` | MIT |
| `tailwindcss` | MIT |
| `vccs` | MIT |
| `vue` | MIT |
| `vue-i18n` | MIT |
| `vue-router` | MIT |

## 开发依赖（web-app）

- `typescript`：Apache-2.0
- `@iconify-json/lucide`、`@iconify-json/tabler`：ISC
- 其余开发依赖主要为 MIT 许可（如 Vite、Vitest、ESLint、Prettier、vue-tsc、oxlint、jsdom 等）

## 桌面端依赖（desktop-app）

桌面端（Electron 45 + electron-builder 26 + Vue 3 / Nuxt UI 4 / Tailwind CSS 4 + Guten OCR / onnxruntime-web / OpenCV.js 等）的运行时与开发依赖摘要、OCR 模型和第三方许可说明见 [desktop-app/THIRD-PARTY-NOTICES.md](desktop-app/THIRD-PARTY-NOTICES.md)。桌面端包含的官方 Warframe 游戏图标与图片来自 `web-app/public/codex` 与 `web-app/public/worldstate`，遵循同一份 [NOTICE](NOTICE) 约束。

## 说明

- 以上列表为直接依赖摘要，不构成法律意见；传递依赖的许可证请通过 `pnpm licenses` 或各包自带文件核对。
- 官方 Warframe 游戏素材与品牌素材不属于上述依赖，其使用约束见 [NOTICE](NOTICE) 与 [web-app/public/NOTICE.md](web-app/public/NOTICE.md)。
