# TRMNL Third Party Plugin Template

A production-ready starter template for building **TRMNL Third Party (OAuth2) Plugins** on **Cloudflare Workers** with **[Hono](https://hono.dev)**, **TypeScript**, **[TRMNL Framework 3.4](https://trmnl.com/framework/docs/3.4)**, and **[`trmnlp`](https://github.com/usetrmnl/trmnlp)** local preview & headless browser testing.

> **Building a TRMNL Recipe (no server required)?** TRMNL recommends Recipes when you don't need OAuth2, a custom settings UI, or your own backend. Use [`hossain-khan/trmnl-plugin-template`](https://github.com/hossain-khan/trmnl-plugin-template) for Recipes.

## What's Included

- **Complete TRMNL Third Party Lifecycle** (per [TRMNL Plugin Marketplace Docs](https://docs.trmnl.com/go/plugin-marketplace/introduction)):
  - `GET /install` — Exchanges `code` at `POST https://trmnl.com/oauth/token` (handling HTTP 200 `{ error: true }`) **before** redirecting verbatim to `installation_callback_url`
  - `POST /webhook/installed` — Stores user `uuid`, `plugin_setting_id`, `first_name`, timezone/locale, and default preferences (data minimization: email is not stored by default)
  - `GET /manage` & `/settings` — Verifies TRMNL's RS256 JWT against `https://trmnl.com/.well-known/jwks.json` (`sub`, `aud`, `exp`), sets a signed HttpOnly session cookie, redirects to a clean `/settings` URL, and returns to TRMNL with `?force_refresh=true`
  - `POST /markup` — Parses form-encoded `trmnl[...]` bracket params, applies per-user preferences & Workers KV caching, and returns all 4 required layouts (`markup`, `markup_half_horizontal`, `markup_half_vertical`, `markup_quadrant`) + `merge_variables`
  - `POST /webhook/uninstalled` — Idempotently deletes user data & cache entries
  - `GET /`, `GET /docs`, & `GET /support` — Public landing page, hosted Knowledge Base / Setup Guide (required by TRMNL's Plugin Creation form), and demo Support page built with `hono/jsx`
- **3P-Unique Demo Features**:
  - Hosted per-user **Preferences UI** (custom title, personal focus/status note, metric unit suffix, details toggle, optional first-name greeting, and server-side cache TTL)
  - Collapsible **TRMNL 3P Flow & Live Data Inspector** on `/settings` showing Workers KV keys, PII-minimized profile data, live `merge_variables`, and the exact sanitized `POST /markup` headers + `trmnl[...]` payload from the last refresh (opt-in via `SHOW_DEBUG_INSPECTOR = "true"`; set to `"false"` before public launch to also skip debug KV writes)
  - Development-only **device specs badge** (`width x height · orientation · bit-depth`) rendered across all 4 layouts via `dev_device_badge` so developers can verify device metadata on real hardware (remove before publishing)
  - Server-side **Workers KV caching** with 7-second fetch timeout and stale-cache / `has_data: false` fallback to stay resilient under TRMNL's 10-second timeout
  - **Security hardening out of the box**: Hono `secureHeaders()` with per-request CSP nonce, `Cache-Control: no-store` on `/manage` & `/settings`, CSRF protection on `/settings`, origin-verified `/install` redirects, and verified Bearer tokens on `/webhook/installed`
- **Platform-Agnostic Core**: All TRMNL protocol logic lives in `src/core/` behind a `PluginStore` interface, so adding a Vercel / Upstash Redis or Node adapter is a thin wrapper.
- **TRMNL Framework 3.4 Views & Visual QA**: Reuses the 4 responsive Liquid views (`src/views/`), `scripts/check-markup.ts`, `trmnlp` native `third_party:` preview & headless Firefox testing, and the persistent `docs/layout-audit/` workflow.

## Quick Start

### 1. Install dependencies & set up local secrets

```bash
npm install
cp .dev.vars.example .dev.vars
```

### 2. Run typecheck, markup checks, and server tests

```bash
npm run validate
```

### 3. Run the Cloudflare Worker locally & preview with `trmnlp`

```bash
# Terminal 1: start the Cloudflare Worker on http://localhost:8787
npm run dev

# Terminal 2: smoke-test /health, /docs, /support, and /markup
npm run simulate

# Or preview all 4 layouts visually in TRMNL's local preview server:
# (If using Docker bin/trmnlp on macOS, temporarily set host.docker.internal:8787 in .trmnlp.yml)
npm run serve
```

### 4. Run headless browser visual tests (all 4 views × devices × orientations)

```bash
npm run test:visual     # Runs ./bin/trmnlp test --report report (mocks /markup in-process)
npm run layout:report   # Regenerates tests/LAYOUT_TESTS.md & tests/images/
npm run layout:audit    # Validates docs/layout-audit/layout-render-assessments.json
```

## Deploy to Cloudflare Workers

### Option A: Cloudflare Git Auto-Deploy (Recommended — No GitHub Secrets Needed)

1. In the Cloudflare Dashboard (*Storage & Databases → KV*), create a KV namespace (e.g. `PLUGIN_KV`), copy its 32-char **Namespace ID**, and replace `id` in [`wrangler.toml`](wrangler.toml).
2. In *Workers & Pages → Create → Workers → Connect to Git*, select your repository:
   - **Build command:** `npm run build` (runs `tsc --noEmit`)
   - **Deploy command:** `npx wrangler deploy`
3. Deploy and verify `https://<your-worker-domain>/health` returns `{"ok":true}`.
4. Print your 6 registration URLs and paste them into [https://trmnl.com/plugins/my/new](https://trmnl.com/plugins/my/new) (requires TRMNL Developer Edition):
   ```bash
   npm run register:print -- https://<your-worker-domain>
   ```
5. Copy **Client ID** & **Client Secret** from [https://trmnl.com/plugins/my](https://trmnl.com/plugins/my). In Cloudflare Dashboard, open your Worker's **Settings → Runtime variables and secrets** *(Production — **not** Build variables!)* and add 3 **Secret** entries:
   - `TRMNL_CLIENT_ID`
   - `TRMNL_CLIENT_SECRET`
   - `SESSION_SECRET` (any random 32+ char string, e.g. `openssl rand -hex 32`)
6. Click **Install** on your plugin card at [https://trmnl.com/plugins/my](https://trmnl.com/plugins/my) to test the full flow end to end. Before publishing publicly, set `SHOW_DEBUG_INSPECTOR = "false"` in [`wrangler.toml`](wrangler.toml).

### Option B: CLI Deploy (`wrangler`)

```bash
npx wrangler kv namespace create PLUGIN_KV
# Paste the returned ID into wrangler.toml, then:
npm run deploy
npx wrangler secret put TRMNL_CLIENT_ID
npx wrangler secret put TRMNL_CLIENT_SECRET
npx wrangler secret put SESSION_SECRET
```

See [`docs/GOING_LIVE.md`](docs/GOING_LIVE.md) for the complete publishing checklist and review email template, and [`GETTING_STARTED.md`](GETTING_STARTED.md) for customizing data sources, preferences, and adapters.

## Project Structure

```text
trmnl-3p-plugin-template/
├── src/
│   ├── core/
│   │   ├── app.ts                    # Hono routes (/, install, webhooks, manage, settings, markup, docs, support)
│   │   ├── data.ts                   # Pluggable metric fetcher + per-user KV cache
│   │   ├── render.ts                 # Composes shared + 4 layouts & computes merge_variables
│   │   ├── store.ts                  # PluginStore interface + MemoryPluginStore
│   │   └── trmnl/                    # types, bracket-form parser, token exchange, RS256 JWT, HMAC session
│   ├── adapters/
│   │   └── cloudflare/               # worker.ts + CloudflareKvStore (KVNamespace)
│   ├── ui/                           # hono/jsx pages (/, /settings, /docs, /support, errors + Layout)
│   └── views/                        # TRMNL Framework 3.4 Liquid views (shared + 4 layouts)
├── tests/
│   ├── unit/                         # Form parser, token exchange, HMAC session, KV store tests
│   ├── flows/                        # Full OAuth -> webhook -> manage -> markup -> uninstall lifecycle test
│   └── plugin_spec.rb                # Headless Firefox visual test matrix via trmnlp
├── scripts/
│   ├── check-markup.ts               # Framework 3.4 & 3P Liquid linter
│   ├── register-print.ts             # Prints exact URLs for https://trmnl.com/plugins/my/new
│   ├── simulate-trmnl.ts             # Local smoke test against wrangler dev
│   └── generate-layout-*.{cjs,py}    # Visual gallery & layout audit report generators
├── docs/
│   ├── GOING_LIVE.md                 # Registration, E2E verification, privacy & review email template
│   └── layout-audit/                 # Persistent visual layout audit JSON + HTML report
├── assets/icon.{svg,png}             # 512x512 marketplace icon
├── wrangler.toml                     # Cloudflare Workers config + KV binding + .liquid text rule
├── .trmnlp.yml                       # trmnlp third_party preview config
└── AGENTS.md                         # AI coding agent instructions (Framework 3.4 + 3P server rules)
```

## License

MIT — derived from [`hossain-khan/trmnl-plugin-template`](https://github.com/hossain-khan/trmnl-plugin-template).
