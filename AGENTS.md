# TRMNL Third Party Plugin — AI Agent Instructions

This repository is a starter template for **TRMNL Third Party (OAuth2) Plugins** running on **Cloudflare Workers** (Hono + TypeScript), using **TRMNL Framework 3.4** for screen markup and **`trmnlp`** (`third_party:` mode) for local visual testing.

## 1. Read First — Official TRMNL Production References

Always read these bundled references before modifying markup, proposing layout fixes, or auditing screenshots:

| # | Reference | What it covers |
|---|---|---|
| 1 | [`.claude/skills/trmnl/SKILL.md`](.claude/skills/trmnl/SKILL.md) | Complete TRMNL skill overview & MCP server setup |
| 2 | [`.claude/skills/trmnl/references/agent_prompt.md`](.claude/skills/trmnl/references/agent_prompt.md) | Core rules: view dimensions (`800×480`, `800×240`, `400×480`, `400×240`), layout system, dithering, no-custom-styles, no-emojis |
| 3 | [`.claude/skills/trmnl/references/template_guide.md`](.claude/skills/trmnl/references/template_guide.md) | Complete TRMNL Framework 3.4 design system reference |
| 4 | [`.claude/skills/trmnl/references/framework_v3_guide.md`](.claude/skills/trmnl/references/framework_v3_guide.md) | Framework v3 supplement: chromatic palette, `TRMNLCharts`, `TRMNLMaps`, `image--adaptive` |
| 5 | [`.claude/skills/trmnl-layout-audit/SKILL.md`](.claude/skills/trmnl-layout-audit/SKILL.md) | Invocable `trmnl-layout-audit` visual audit workflow |
| 6 | [`docs/GOING_LIVE.md`](docs/GOING_LIVE.md) | Third Party plugin registration, E2E checklist, and review email template |

## 2. Autonomous Verification Workflow

Whenever you modify files in `src/`, `tests/`, or `.trmnlp.yml`, run this verification loop before finishing:

1. **Typecheck, Markup Rules & Server Lifecycle Tests**:
   ```bash
   npm run validate
   # Runs: tsc --noEmit && tsx scripts/check-markup.ts && vitest run
   ```
   *(Note: `trmnlp lint` only applies to Recipes in `src/*.liquid` and skips Third Party plugins; `npm run check:markup` replaces it for 3P views.)*

2. **Headless Browser Visual Tests (`trmnlp test`)**:
   ```bash
   npm run test:visual
   # Runs: ./bin/trmnlp test --report report
   ```
   Tests all 4 layouts (`full`, `half_horizontal`, `half_vertical`, `quadrant`) across `og_png`, `og_bwry`, `v2`, and `frame` (landscape + portrait, dark mode, long strings, and 3P preference states).
   - **Device & aspect-ratio gaps**: See the `https://trmnl.com/api/models` summary table in [`docs/layout-audit/README.md`](docs/layout-audit/README.md) and the raw snapshot in [`docs/layout-audit/trmnl-models-snapshot.json`](docs/layout-audit/trmnl-models-snapshot.json) (68 listed models). Current matrix covers the main first-party aspect ratios (`5:3`, `4:3`, `16:9`), but omits `og_plus` (2-bit), `screen--sm` (`amazon_kindle_2024`), ultra-compact/wide BYOD (`playdate` `400×240`, `zectrix_note4` `400×300`, `palma` `824×412` `2:1`), and short `16:9` `screen--lg` (`1067×600`).
   - **Keep visual test mocks in sync**: `tests/plugin_spec.rb` mocks `POST /markup` in-process so CI runs without Wrangler. Whenever you add, rename, or change `merge_variables` in `src/core/render.ts` or `src/core/data.ts` (or add new user preferences in `src/core/trmnl/types.ts`), update `markup_mocks` and the `data variation scenarios` in `tests/plugin_spec.rb` with matching sample & edge-case values so visual tests cover them too.

3. **Persistent Visual Layout Audit (`docs/layout-audit/`)**:
   ```bash
   npm run layout:report    # Refresh tests/images/ and tests/LAYOUT_TESTS.md
   npm run layout:sheets    # Optional: tile 4 views per device/orientation into _build/contact-sheets/
   npm run layout:audit     # Validate 100% coverage in layout-render-assessments.json & regenerate HTML report
   ```
   - When cloning this template for a new plugin, replace the starter `Devel TRMNL 3P` metadata, `variations`, `findings`, and `renderings` in `docs/layout-audit/layout-render-assessments.json` with your new plugin's visual audit.

## 3. Non-Negotiable TRMNL Third Party Server Rules

1. **Exchange `code` BEFORE Redirecting**: In `GET /install`, always `POST https://trmnl.com/oauth/token` (form-encoded `code` only — no `client_id` or `client_secret`) and persist the `access_token` **before** redirecting to `installation_callback_url`. Otherwise TRMNL sends the install success webhook with no `Authorization` header.
2. **Check HTTP 200 `{ error: true }`**: TRMNL's `/oauth/token` endpoint returns HTTP `200` even on an invalid code (`{ "error": true, "message": "invalid code" }`). Always inspect the JSON body.
3. **Treat `installation_callback_url` as Opaque (Origin-Pinned)**: Verify that `installation_callback_url` matches `TRMNL_BASE_URL`'s exact origin (preventing open redirects), then redirect to it verbatim so extra query params like `playlist_item_id` are preserved.
4. **Verify RS256 JWT on `/manage`**: Never trust `?uuid=` without verifying `?jwt=` against `https://trmnl.com/.well-known/jwks.json` (`RS256`, `sub === uuid`, `aud === TRMNL_CLIENT_ID`, not expired). Register `/manage` **without** a query string of its own, set `Cache-Control: no-store` and `Referrer-Policy: no-referrer`, and redirect to a clean `/settings` URL after setting a signed HttpOnly session cookie.
5. **Form-Encoded Bracket Params on `/markup`**: TRMNL sends `POST /markup` as `application/x-www-form-urlencoded` with nested keys (`trmnl[device][width]=800`), NOT JSON.
6. **10-Second Markup Budget & All 4 Layouts**: Respond well under 10s (use Workers KV caching + fetch timeout/fallback) and return all 4 layout keys (`markup`, `markup_half_horizontal`, `markup_half_vertical`, `markup_quadrant`) plus `merge_variables`. Gate `store.setLastMarkup()` behind `config.showDebugInspector` so production does not burn KV write quotas.
7. **Verified, Idempotent Webhooks & Data Minimization**: Install and uninstall webhooks are sent once with **no retries**. On `POST /webhook/installed`, reject unknown Bearer tokens (`401`) and attempts to rebind a token to a different `user.uuid` (`409`). Keep handlers idempotent, store minimal PII (do not store user email unless explicitly needed, never log PII/tokens), and delete all user data on uninstall.
8. **Web UI (`hono/jsx`), CSP `form-action`, & CSRF**: Build HTML pages in `src/ui/*.tsx` using `hono/jsx` (auto-escaped by default) and pass `c.get("secureHeadersNonce")` to any inline `<script>`. Keep `TRMNL_BASE_URL`'s origin in CSP `form-action` (Chromium/Safari enforce `form-action` on the `302` redirect back to TRMNL after `POST /settings`), and scope `csrf()` middleware only to browser-cookie routes (`/settings`) — never to Bearer-authenticated `/webhook/*` or `/markup`.

## 4. Non-Negotiable TRMNL Framework 3.4 Markup Rules

1. **ONLY `merge_variables` in Liquid**: In Third Party plugins, `trmnl.*` globals and `custom_fields_values` are **not** available in Liquid. Compute all user/device/preference-derived values on the server in `src/core/render.ts`.
2. **NO Custom CSS or Inline Styles**: Never use `<style>` blocks or inline `style="..."` attributes in `src/views/*.liquid` (only exception: `style="width: X%"` on `.fill` inside `.progress-bar`).
3. **NO Emojis**: Emojis render as blank tofu boxes on e-ink hardware.
4. **NO `<div class="view">` Wrapper**: Start every view in `src/views/` directly with `<div class="layout ...">`, with `<div class="title_bar">` as a sibling.
5. **Device Prefixes & Portrait Cascade**: `sm:` targets Kindle; `md:` targets OG and Frame; `lg:` targets TRMNL X. There is no `frame:` or `xl:` CSS prefix — pass `is_frame` in `merge_variables` from `src/core/render.ts`. Always include `w--full w--max-full w--min-0` on flex/grid containers and `portrait:grid--cols-1 md:portrait:grid--cols-1 lg:portrait:grid--cols-1` on multi-column grids.
