<div align="center">
  <img src="./packages/desktop-main/buildResources/application_icon.png" width="120" alt="WFNexus" />
  <h1>WFNexus Desktop</h1>
  <p>Warframe companion desktop client built with Electron and a pure-Vite monorepo</p>
  <p><a href="./README.md">中文</a> | ENGLISH</p>
</div>

## Features

- A fully separate desktop UI: left sidebar (Home, World state, Custom panels, Planning, Fissures & relics, Library, Builds & guides and more at the top; capsule server/language switches, colored offline storage status, subscriptions and account at the bottom), Nuxt UI 4 + Tailwind 4 + Tabler icons; no Web pages are reused. Every page shows its current server and language badges beside the title.
- Main window, capture HUD and tray. Closing the window keeps the app in the tray so hotkeys and notifications keep working.
- World state follows the Web layout with a secondary left nav and detail pane (custom dashboard, cycles, sortie/Archon Hunt/Archimedea/Descendia/Clan Weekly/Steel Path, 1999 calendar, per-hub bounties, shops and arbitration); Fissures & relics as its own entry; Library with full-width Web-style detail pages. Game icons and images from Web (`codex/`, `worldstate/`) are bundled for offline use, fixing broken codex images.
- Planning supports both/tabs/todos-only/plan-only modes and links to World state; settings use General / Capture / Data & cache tabs with readable OS version and a dedicated legal & community section.
- Todos, crafting goals, material farming and inventory. Guest data stays local per realm and merges after sign-in.
- Riven range calculator (shapes, ranks, all available stats).
- Capture assistant: global `F5` captures the game window, runs bundled local OCR (no second download), recognizes relic rewards with market references or parses Riven card stats, and shows the result in a separate HUD.
- Window matching uses both titles and process names (built-in `Warframe`, `WF`, `星际战甲`; custom keywords supported).
- Builds & guides (builds, guides, likes, comments), market (WFNexus market, Warframe Market orders, my market), account (Bearer auth, 2FA, check-in/XP, sessions), subscriptions and notifications (desktop device with `desktop + local` channel, live SSE, native notifications, local schedules).
- Manual offline storage (downloads public data packs into IndexedDB), off by default.

## Toolchain

Node.js ≥ 26, pnpm 11, Vite 8 (Rolldown) with independent configs for main/preload/renderer (no electron-vite), Electron 45, electron-builder 26, Vue 3 + Nuxt UI 4 + Tailwind 4, Vitest + oxlint + ESLint + oxfmt.

## Commands

```bash
pnpm install
pnpm dev          # Vite dev server + main/preload watchers + Electron
pnpm build        # type-check + production builds for all three targets
pnpm test         # main / preload / renderer unit tests
pnpm build:app:release  # installers for the current platform
```

## Packaging results (Windows 0.1.0)

- NSIS installer: ~129 MB
- Portable executable: ~119 MB (data goes to `data/` next to the executable)
- Unpacked directory: ~361 MB (Electron runtime + 51 MB `app.asar`, including 16 MB OCR models and 15 MB ONNX WASM)

macOS and Linux targets are configured but have not been built or verified in this environment.

## Server requirements

The API must allow the desktop origin `app://localhost` in CORS and Better Auth trusted origins, and accept notification devices with `platform=desktop, channel=local`. Those changes are committed in `wfnexus-server`.

See `README.md` for the full list of known limitations (notifications require the tray process, JSON subscription rules, offline fallback not wired into views, bundle signing pending, etc.).
