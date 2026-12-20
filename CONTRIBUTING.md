# Contributing

Thank you for your interest in contributing to this TRMNL Third Party plugin template!

## Development Guidelines

### Server & TypeScript (`src/core/`, `src/adapters/`, `src/ui/`)

- Keep `src/core/` platform-agnostic (Web Standard APIs only: `fetch`, `crypto.subtle`, `URLSearchParams`) so additional deployment adapters (Vercel, Node, Bun) stay thin.
- Follow TRMNL's official Third Party lifecycle rules:
  - Exchange `code` at `POST https://trmnl.com/oauth/token` **before** redirecting to `installation_callback_url`.
  - Check both HTTP status and HTTP 200 `{ "error": true }` responses on token exchange.
  - Verify the RS256 JWKS JWT (`sub`, `aud`, `exp`) on `GET /manage` before setting a session cookie and redirecting to `/settings`.
  - Never persist raw user email by default, and never expose unmasked `access_token` values in UI or logs.
  - Keep `POST /markup` well under TRMNL's 10-second timeout and always return all 4 required layout keys (`markup`, `markup_half_horizontal`, `markup_half_vertical`, `markup_quadrant`) + `merge_variables`.

### Liquid Views & TRMNL Framework 3.4 (`src/views/`)

- **3P Liquid scope**: Only `merge_variables` is available in `src/views/*.liquid` (no `trmnl.*` globals or `custom_fields_values`). Compute user/device/preference values in `src/core/render.ts`.
- **Framework 3.4 first**: Always use [TRMNL Framework 3.4](https://trmnl.com/framework/docs/3.4) utilities and valid [Element Sizes](https://trmnl.com/framework/docs/3.4/element_sizes).
- **No `<style>` blocks or inline styles (`style="..."`)** (only exception: `style="width: X%"` on `.fill` inside `.progress-bar`).
- **No emojis** in view markup (render as tofu boxes on e-ink).
- **No `<div class="view">` wrapper**: Start each view in `src/views/` directly with `<div class="layout ...">`, with `<div class="title_bar">` as a sibling.

## Testing & Verification

Before opening a pull request, run:

```bash
npm run validate               # tsc --noEmit, scripts/check-markup.ts, vitest run
npx wrangler deploy --dry-run  # Verify Cloudflare Worker bundle
npm run test:visual            # Headless Firefox visual tests across devices & orientations
```

## Questions?

- Review [`README.md`](README.md), [`GETTING_STARTED.md`](GETTING_STARTED.md), [`docs/GOING_LIVE.md`](docs/GOING_LIVE.md), and [`AGENTS.md`](AGENTS.md).
