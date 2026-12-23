# wfnexus-web

WFNexus desktop Web client built with Vue 3 SPA, Vite, TypeScript, Vue Router, Pinia, Axios, vue-i18n, Tailwind CSS 4, Nuxt UI 4, TanStack Vue Query, Unhead and @vueuse/motion.

## Features

- Email registration, email verification, sign-in, password reset and account settings.
- Two data spaces per account (Global active, China realm shown as coming soon).
- Public read-only Global world state dashboard at `/worldstate` (no sign-in required):
  - World time, daily/weekly resets, environment cycles (Earth, Cetus, Orb Vallis, Cambion Drift, Zariman, Duviri).
  - Daily Sortie, Archon Hunt, Arbitration, Void Trader, Darvo's Deal, Nightwave, Steel Path (rotation and daily incursions), Deep/Temporal Archimedea, alerts, invasions, events, Sentient Outpost.
  - Full bounties for all hubs: Cetus, Fortuna, Deimos, Zariman, Cavia, The Hex and the three Fornax hubs.
  - Server-time-based countdowns, 30-second auto refresh, manual refresh, stale-cache and error states.
- Public read-only Global fissures page at `/fissures` (no sign-in required):
  - Live normal, Steel Path and Void Storm fissures from the official feed, grouped by kind, with era filter, era icons on tier badges, remaining-time countdowns, "ending soon" warnings and era badges that deep-link to the relic table. Query state (`?era=`) is kept in the URL for sharing and reloads.
  - Future fissure predictions are intentionally omitted because no maintained public prediction feed is available.
- Public read-only Global relic table at `/relics` (no sign-in required):
  - All 839 base relics with unvaulted-first ordering, era/vaulted filters, era icons on relic cards and reward-name search (English and Chinese) for reverse lookup.
  - Relic detail panel with the four refinement chance tables, reward item icons, rarity icons and drop locations (`?relic=` deep link). Drop location names intentionally stay in the official English wording.
  - Vaulted relics are marked and show no drop locations.
- Public read-only Global item database at four independent routes (no sign-in required, shared database tabs):
  - `/items`: searchable item list (Warframes, primary/secondary/melee weapons, companions, Archwing, arcanes, gear) with category pills and counts, 48-per-page pagination, and a detail panel (`?item=`) showing images, stats, damage, passive, abilities, rank effects, build recipe (credits, build time, components) and drop sources.
  - `/mods`: searchable MOD list with type, polarity and rarity facet filters (with counts) and pagination; detail panel (`?mod=`) showing stats, augment/tradable flags, ranked effects and drop sources.
  - `/resources`: searchable resource list with type filter and pagination; detail panel (`?resource=`) with description, tradable flag and drop sources.
  - `/drops`: bidirectional drop lookup grouped by location/task with 12-row expandable previews, keyword suggestions, pagination, and links from dropped items/MODs/resources to their catalog detail pages; empty keyword shows summary counts and example searches.
  - Entity drop lists are paginated locally (10 per page) to keep large drop tables responsive. Query state (`q`, `category`, `type`, `polarity`, `rarity`, `page`, `item`/`mod`/`resource`) is kept in the URL; out-of-range pages clamp to the last available page. Product-facing copy intentionally omits internal data-version/snapshot labels.
- Public read-only Global codex at six routes with shared category tabs (no sign-in required): `/codex/enemies`, `/codex/fish`, `/codex/conservation`, `/codex/objects`, `/codex/lore` and `/codex/quests` (`/codex` redirects to enemies).
  - Every raw source entry is shown separately (no duplicate/variant merging) with 48-per-page pagination, localized/English name search, faction filter for enemies and group filter when a category has multiple groups (e.g. lore fragments/songs/Fighter Frame). Query state (`q`, `faction`, `group`, `page`, `entry`) is kept in the URL and out-of-range pages clamp to the last page.
  - Detail panel (`?entry=`) shows image or category icon, category/group/faction/variant/secret/tradable badges, scan requirement, full description and transmission text, enemy stats, damage resistances with element modifiers, and drops that link to the matching item/MOD/resource catalog pages.
  - Signed-in users can record scan count and unlock state per entry (`PUT`/`DELETE /api/v1/codex/progress`), see progress survive reloads, and see unlock/scan badges on list cards; guests can always browse codex data and see a sign-in prompt for progress tracking. Progress is account- and realm-scoped; CN realm stays unavailable/coming soon.
- Todo & Planner at `/planning` (public; guest local mode without sign-in; desktop left/right split, mobile tabs):
  - Todos column/tab starts empty and shows user-added World State tasks in daily, weekly and limited groups plus a separate custom todo group. Each group header shows completion progress and an Add button; the top "Add todo" dialog has daily / weekly / limited / custom tabs. Daily, weekly and limited World State tasks can be added as one-time or auto-repeat (recurring limited tasks reset on the next visit; one-time limited tasks stay marked ended after expiry); the custom tab defaults to no cycle and can choose daily/weekly with auto-repeat or one-time, plus a target quantity and optional note. Custom todos track progress one step at a time (with a decrease control) and reset progress by cycle when repeating; one-time daily/weekly tasks disappear after their cycle.
  - World State card buttons toggle add/remove ("Add to todos" / "Remove from todos") without navigating away; added system tasks can also be removed from the todo group.
  - Plan column/tab tracks crafting goals (statuses `planned`, `farming`, `crafting`, `done`, quantity 1–999, manual crafting countdown with reset/finish, delete, up to 30 active goals, each card showing its own required materials and quantities as full-width chips) and material farming plans ("材料刷取计划"; search the unified material catalog from `/api/v1/planning/material-options`, choose target quantity when adding, resource/drop links; collected amounts are edited in the summary). Craftable resources such as Auroxium/Coprite Alloy are flagged "可铸造" in the material tab and are added as crafting plans with their recipes instead of material plans. The plan summary shows crafting Credits, sequential craft time and parallel craft time from in-game recipes with an explanatory hint, and merges recipe requirements with material plans into one list showing required counts, farming targets and editable "已收集" collected amounts with icons. Rows highlight when collected amounts meet the threshold; each crafting goal's start button becomes "可以开始铸造" when the shared collected pool covers its materials, and starting consumes those materials (cross-deducting shared materials across goals). Recipe detail drop places are localized into Chinese (planets, nodes, levels, bounties and rotations). The "Add to plan" modal uses tab pagination for crafting targets/materials, keeps tabs, search and filter chips fixed while only results scroll, and includes the target recipe detail.
  - Target detail links to the matching item/resource catalog page; item detail panels expose an "Add to plan" button for craftable targets and omit it for non-craftable items.
  - Guest data is stored locally under `wfnexus.guestTodos.v1`, `wfnexus.guestCrafting.v1` and `wfnexus.guestMaterials.v1` (including collected inventory) only after user actions. On sign-in, one unified merge banner merges todos, crafting goals, material plans and collected inventory into the account; account mode persists through `/api/v1/todos`, `/api/v1/crafting/goals`, `/api/v1/planning/materials` and `/api/v1/planning/inventory`.
  - Planning cards keep their required material list collapsible, show per-material collected state, readiness badges and exact missing items; completed crafting goals and completed material farming plans replace the delete button with a direct check button (without clearing collected inventory). Material farming target quantities are not capped at 999, and collected amounts support batch increment/decrement dialogs. Legacy craftable-resource material plans can be converted to crafting plans with their recipes. The page header lets users choose the display mode: show both (default desktop split), tabs, todos only or plan only, persisted locally.
  - Legacy `/todos` and `/crafting` URLs redirect to `/planning` preserving query parameters; `/crafting?target=<id>` opens the add-planning dialog with that target's detail. Entry points are a single header nav item, home module card, footer link, World State quick-add and item detail "Add to plan" button. Product-facing copy omits internal data-version/snapshot labels.
- Public read-only Global riven calculator at `/riven` (no sign-in required):
  - Pick any of the 636 Riven-compatible weapons (search by Chinese or English name; primary/secondary/melee, Archgun, companion weapons, Zaw strikes and Kitgun chambers), a riven shape (`++`, `++-`, `+++`, `+++-`), rank 0–8 and positive/negative stats.
  - Shows the minimum and maximum roll range for each selected stat, spliced/positive-only badges and recipes, quirk notices (melee heavy-attack critical chance, bow fire rate) and eligibility notices (uncertain/vintage), plus a collapsible table of every stat available on the weapon.
  - Query state (`weapon`, `shape`, `rank`, `pos`, `neg`) is kept in the URL for sharing and reloads; the default shape is `++-` and max rank is omitted. Stat rules are summarized on the page; score estimation, target-stat probability lookup and market pricing are intentionally out of scope. Product-facing copy omits internal data-version/snapshot labels.
  - Item detail panels for Riven-compatible weapons show a "Riven calculator" button that opens `/riven?weapon=<itemId>`; non-Riven items (e.g. Sirocco, Zaw grips, Arch-Melee) do not show it.
- Account settings page at `/settings/account` (sign-in required) includes the account profile, an experience and check-in card, and the two data spaces:
  - Shows total XP, today's check-in status and the next reset time (daily at 00:00 UTC / 08:00 Beijing time), with an inline "Check in" action that awards 3 XP once per day, disables after success and handles duplicate check-ins (`409 ALREADY_CHECKED_IN`) by refreshing state.
  - Paginated check-in history and XP ledger (20 per page) with loading, error and empty states; ledger sources are mapped to localized labels with a fallback for future sources. All data comes from `/api/v1/experience` and `/api/v1/checkins`.
- Community hub and player content (sign-in required; guests see a sign-in gate):
  - `/community` hub with tabs for published builds, published guides, "My content" (own builds/guides including drafts and hidden items) and admin-only reports (status filter open/resolved/dismissed/all, target preview, dismiss/hide/delete actions). Search, category, pagination and tab state (`tab`, `q`, `category`, `page`, `mineType`, `reportStatus`) are kept in the URL.
  - Full build simulator editor at `/community/builds/new` and `/community/builds/:id/edit`: pick a Warframe/weapon target by search, category and pagination; equip MODs per slot (normal slots, aura/stance, exilus, arcanes), change ranks and polarities, and see capacity (`used / max`), Forma count, mod/arcane counts, estimated stats and special effects update live. Drafts can be saved even when capacity is exceeded; structural errors and the publish capacity check are explained inline, and publishing requires a title and no validation errors. Published builds can be edited, reverted to draft or deleted; hidden builds are read-only with a delete option.
  - Build detail at `/community/builds/:id` with target link, loadout, capacity/Forma summary, computed stats, special effects, owner actions, comment section (published builds) and report form for other users.
  - Guide editor at `/community/guides/new` and `/community/guides/:id/edit`: attach an item, MOD, resource or codex entry (target is locked after creation), write title and body, save as draft, publish, update, revert to draft or delete. Guide detail at `/community/guides/:id` shows the body, attached target link, owner actions, comments and report form.
  - Shared entity community panel on item, MOD, resource and codex details with builds (where applicable), guides and comments tabs; guests see a sign-in prompt instead of UGC.
  - Comments support create, edit and delete; reporting supports spam/abuse/misleading/other with optional details and surfaces duplicate or own-content restrictions. Hidden, drafted or deleted content resolves to not-found or read-only states for non-owners.
  - Chinese/English copy, loading/error/empty states and responsive mobile layouts (no horizontal overflow at 390px width) are covered; product-facing copy omits internal data-version/snapshot labels.
- Header navigation includes dashboard modules (world state, fissures & relics, community, items, MODs, riven calculator, resources, drops, codex, planning and account settings) on desktop and a collapsible menu with auth actions on smaller screens; home module cards link to these modules. Query state (`era`, `vaulted`, `q`, `relic`) is kept in the URL.
- Interface languages: Simplified Chinese and English.
- Anonymous browsing keeps no public game data or community content locally and only persists language/theme preferences, router scroll positions and, once the guest chooses to add or edit todos, crafting goals or material goals, the guest todo list, crafting plan or material goals. All community features require sign-in and are never cached in guest storage.

## Setup

```sh
pnpm install
```

The Vite dev server runs on `http://localhost:5173` and proxies `/api` to `http://localhost:3000`
(override with `VITE_DEV_PROXY_TARGET`). Set `VITE_API_URL` to call an API on another origin.

## Scripts

```sh
pnpm dev
pnpm build        # vite build + vue-tsc
pnpm test:unit --run
pnpm lint
pnpm format
```
