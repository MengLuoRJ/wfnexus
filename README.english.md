<div align="center">
  <a href="https://wfnexus.net" target="_blank">
    <img src="./apps/web/public/wfnexus-mark.svg" width="128" alt="WFNexus">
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

WFNexus is a reference and tools project for Warframe players. This repository is the **public Web client monorepo** for WFNexus, containing the Web application and public API contract types.

> The WFNexus API server and mobile apps are separate private projects and are not part of this repository. The Web app connects to the official API through `VITE_API_URL`.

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

## Getting Started

Requirements:

- Node.js `^22.18.0 || >=24.12.0`
- pnpm 11 (preferably the version pinned by `packageManager`)

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local # adjust as needed
pnpm dev
```

The development server runs at `http://localhost:5173` and proxies `/api` to `http://localhost:3000` (override with `VITE_DEV_PROXY_TARGET`).

Common commands (run from the repository root):

```bash
pnpm dev          # start the Web dev server
pnpm type-check   # type-check Web and api-schema
pnpm test         # run Web unit tests
pnpm lint         # run oxlint and eslint
pnpm build        # build production bundle
```

See [apps/web/README.md](apps/web/README.md) for environment variables, proxy details and more.

## Building & Deployment

The Web app is a static SPA. Build the assets and serve them with Nginx; no Docker or deploy script is required:

```bash
pnpm install --frozen-lockfile
pnpm build        # output: apps/web/dist
```

Production environment variables are injected at build time and can be placed in `apps/web/.env.production`:

| Variable | Description |
| --- | --- |
| `VITE_API_URL` | WFNexus API origin, e.g. `https://api.wfnexus.net` |
| `VITE_SENTRY_DSN` | Sentry DSN for the Web frontend; leave empty to disable reporting |
| `VITE_ICP_NUMBER` | ICP filing number shown in the footer; leave empty to hide |
| `VITE_PSB_NUMBER` | Public security filing number shown in the footer; leave empty to hide |

Publish the contents of `apps/web/dist/` to `/var/www/wfnexus-web/` and use [deploy/nginx/wfnexus-web.conf](deploy/nginx/wfnexus-web.conf) as the Nginx site template. Adjust the domain, certificate paths and API origin as needed, then reload Nginx.

## Repository Structure

```text
.
├── apps/
│   └── web/                 # Vue 3 + Vite + Nuxt UI Web client
├── packages/
│   └── api-schema/          # Public API contract types (types only, generated from the server)
├── deploy/                  # Nginx site configuration for the static Web site
├── docs/                    # Public architecture and development docs
├── LICENSE                  # BSD-3-Clause
├── NOTICE                   # Brand and game asset exceptions
└── THIRD_PARTY_NOTICES.md   # Third-party dependency license summary
```

## Internationalization

UI messages live in `apps/web/src/i18n/messages/` and support three locale codes:

| Locale | Language | Realm |
| --- | --- | --- |
| `zh-CN` | Simplified Chinese | Global |
| `en-US` | English | Global |
| `zh-Hans` | Simplified Chinese | CN |

Pull requests to improve translations or fill missing strings are welcome.

## Realm Data Spaces

Plans, todos, collection progress, world state panels and cycle customizations are stored per server realm (`global` / `cn`). Local mode uses the same realm isolation, and account data syncs separately per realm after sign-in. Refer to Issues and documentation for current implementation status and roadmap details.

## API Contract

`packages/api-schema` contains only the public TypeScript types required by clients, with no internal permissions, rate limits or sensitive server fields. It is generated from the private server's `wfnexus-server/src/public-api/`; do not edit generated files in this repository manually. Open an Issue if a public contract needs to change. See [packages/api-schema/README.md](packages/api-schema/README.md).

## Support & Chat

- WFNexus QQ Group: [1127289916](https://qm.qq.com/cgi-bin/qm/qr?k=ompMGdocRdUcn8_kZoj5U047_mVcPuer&jump_from=webapi&authKey=KTYqzWHV87iNOZHbN+2kmuNR2rU2XiGZhQy1hdTxasr06y7Y3CMxQAJLadDVTRZQ)
- WFNexus Discord Server: https://discord.gg/C5Xd7waJ3Z
- Email: support@wfnexus.net

## Contributing

Issues and Pull Requests are welcome. Before contributing, please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Report security issues privately according to [SECURITY.md](SECURITY.md).

More public documentation is available in [docs/README.md](docs/README.md).

## License & Notices

- Code in this repository is licensed under [BSD-3-Clause](LICENSE).
- Trademark, official Warframe asset and third-party dependency exceptions are described in [NOTICE](NOTICE), [apps/web/public/NOTICE.md](apps/web/public/NOTICE.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Warframe and related names, marks and assets are the property of Digital Extremes Ltd. WFNexus is an unofficial fan project and is not affiliated with or endorsed by Digital Extremes.
