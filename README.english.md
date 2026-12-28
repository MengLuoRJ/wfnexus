<div align="center">
  <a href="https://wfnexus.net" target="_blank">
    <img src="./web-app/public/wfnexus-mark.svg" width="128" alt="WFNexus">
  </a>
  <h1>WFNexus</h1>
  <p>A hub of reference data and tools for Warframe players</p>
  <p>
    <a href="./README.md">中文</a> | ENGLISH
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

## WFNexus

WFNexus is a reference and tools project for Warframe players, including the Web app (`web-app`) and the desktop app (`desktop-app`).

🌐 [Official Website](https://wfnexus.net)

## Features

- **World State** — live world state, cycles, fissures, relics and the 1999 calendar.
- **Reference Library** — arsenal, items, MODs, resources, codex, glyphs, palettes, titles and drop sources.
- **Tools & Planning** — riven calculator, crafting and material planning, todos, collection progress and personal spaces.
- **Player Content** — build simulator and sharing, guides, reviews, reports, message center and collaborative Wiki.
- **Trading Market** — WFNexus player orders, credit ratings and Warframe Market price lookup.
- **Account & Security** — email verification, two-factor authentication, device management, login history, personal center and admin console.
- **Locales & Realms** — Global Chinese, Global English and CN Chinese, with `global` / `cn` local and account data isolation.
- **Responsive & Offline Ready** — responsive layouts for desktop and mobile browsers, with PWA icons and web manifest.
- **Desktop App (desktop-app)** — a standalone Electron + pure-Vite client with native notifications, tray, global F5 capture with bundled local OCR (relic reward pricing and Riven parsing), custom panels, offline storage and portable mode. Game icons/images are shared from `web-app/public`.

## Support & Chat

- WFNexus QQ Group: [1127289916](https://qm.qq.com/cgi-bin/qm/qr?k=ompMGdocRdUcn8_kZoj5U047_mVcPuer&jump_from=webapi&authKey=KTYqzWHV87iNOZHbN+2kmuNR2rU2XiGZhQy1hdTxasr06y7Y3CMxQAJLadDVTRZQ)
- WFNexus Discord Server: https://discord.gg/C5Xd7waJ3Z
- Email: support@wfnexus.net

## Getting Started

Requirements:

- Node.js `^22.18.0 || >=24.12.0`
- pnpm 11 (preferably the version pinned by `packageManager`)

```bash
pnpm install
cp web-app/.env.example web-app/.env.local # optional Web env
pnpm dev                                   # start the Web dev server
```

The Web development server runs at `http://localhost:5173` and proxies `/api` to `http://localhost:3000` (override with `VITE_DEV_PROXY_TARGET`).

The desktop app requires Node.js ≥ 26 and runs from the repository root:

```bash
cp desktop-app/.env.example desktop-app/.env.local # optional local setup
pnpm desktop:dev       # Vite dev server + main/preload watchers + Electron
pnpm desktop:build     # type-check + production builds
pnpm desktop:release   # installers for the current platform
```

See [desktop-app/docs/architecture.md](desktop-app/docs/architecture.md) and [desktop-app/docs/building.md](desktop-app/docs/building.md).

Common commands (run from the repository root):

```bash
pnpm dev                  # start the Web dev server
pnpm type-check           # type-check Web and api-schema
pnpm test                 # run Web unit tests
pnpm lint                 # run Web oxlint and eslint
pnpm build                # build the Web production bundle
pnpm desktop:typecheck    # type-check the desktop app
pnpm desktop:test         # run desktop unit tests
pnpm desktop:lint         # desktop oxlint + eslint
pnpm desktop:format:check # desktop format check
pnpm type-check:all       # Web + desktop type-check
pnpm test:all             # Web + desktop tests
```

## Repository layout

```text
wfnexus/
├─ web-app/          # Web app (Vue 3 + Vite + Nuxt UI 4)
├─ desktop-app/      # Electron desktop app
│  ├─ packages/desktop-main / desktop-preload / desktop-renderer / desktop-shared
│  ├─ scripts/       # dev-watch, version sync, Electron vendor targets
│  └─ docs/
├─ packages/         # shared packages: api-schema, gamedata-codex, riven-engine
├─ patches/          # pnpm patches (js-clipper UTF-8 fix)
├─ deploy/           # Nginx config template
└─ docs/             # public docs
```

See [web-app/README.md](web-app/README.md) for environment variables, proxy details and more.

## Internationalization

UI messages live in `web-app/src/i18n/messages/` and support three locale codes:

| Locale | Language | Realm |
| --- | --- | --- |
| `zh-CN` | Simplified Chinese | Global |
| `en-US` | English | Global |
| `zh-Hans` | Simplified Chinese | CN |

Pull requests to improve translations or fill missing strings are welcome.

## Realm Data Spaces

Plans, todos, collection progress, world state panels and cycle customizations are stored per server realm (`global` / `cn`). Local mode uses the same realm isolation, and account data syncs separately per realm after sign-in. Refer to Issues and documentation for current implementation status and roadmap details.

## API Contract

`packages/api-schema` contains only the public TypeScript types required by clients, with no internal permissions, rate limits or sensitive server fields. It is generated from the WFNexus API server; do not edit generated files in this repository manually. Open an Issue if a public contract needs to change. See [packages/api-schema/README.md](packages/api-schema/README.md).

## Contributing

Issues and Pull Requests are welcome. Before contributing, please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Report security issues privately according to [SECURITY.md](SECURITY.md).

More public documentation is available in [docs/README.md](docs/README.md).

## License & Notices

- Code in this repository is licensed under [BSD-3-Clause](LICENSE).
- Trademark, official Warframe asset and third-party dependency exceptions are described in [NOTICE](NOTICE), [web-app/public/NOTICE.md](web-app/public/NOTICE.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Warframe and related names, marks and assets are the property of Digital Extremes Ltd. WFNexus is an unofficial fan project and is not affiliated with or endorsed by Digital Extremes.
