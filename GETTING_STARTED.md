# Getting Started — Customizing Your Third Party Plugin

## 1. Replace the Demo Data Source

Open [`src/core/data.ts`](src/core/data.ts) and replace `defaultMetricFetcher` with your own upstream API call or database query.

- `loadMetricsWithCache` automatically caches the returned `MetricSnapshot` in Cloudflare Workers KV according to the user's `cacheTtlMinutes` preference, enforces a **7-second** upstream fetch timeout, and falls back to stale cached data (or a clean `has_data: false` error state) on failures so `/markup` stays well inside TRMNL's **10-second** timeout.

## 2. Add or Modify User Preferences

1. Update `UserPreferences` and `DEFAULT_PREFERENCES` in [`src/core/trmnl/types.ts`](src/core/trmnl/types.ts).
2. Add form inputs in `SettingsPage` in [`src/ui/pages.tsx`](src/ui/pages.tsx) (or add new `hono/jsx` pages alongside `DocsPage` and `SupportPage`).
3. Parse and validate the new form fields in `POST /settings` inside [`src/core/app.ts`](src/core/app.ts).
4. Map the new preferences into `merge_variables` in [`src/core/render.ts`](src/core/render.ts).

## 3. Customize the 4 Liquid Views

Edit the TRMNL Framework 3.4 templates in [`src/views/`](src/views/):
- `shared.liquid` — Shared partials (`error_state`, `metric_item`, `status_badge`, `dev_device_badge`, `progress_bar`, `title_bar`, `smart_list`, `dithered_image`) and inline SVG icon. Remove the development-only `dev_device_badge` partial (and `buildDevDeviceInfo` in `src/core/render.ts`) before publishing your production plugin.
- `full.liquid` (800×480 OG / 1040×780 X)
- `half_horizontal.liquid` (800×240)
- `half_vertical.liquid` (400×480)
- `quadrant.liquid` (400×240)

**Critical 3P Liquid rule:** In Third Party plugins, TRMNL's Liquid engine ONLY exposes `merge_variables` (NOT `trmnl.*` globals). Compute any user/device/preference values in `src/core/render.ts` and pass them in `merge_variables`.

Run `npm run check:markup` after editing views to enforce Framework 3.4 and 3P constraints.

## 4. Preview & Test Visually

```bash
# Run unit & full OAuth/webhook lifecycle tests
npm run validate

# Run headless Firefox visual tests across OG, BWRY, TRMNL X, and Frame
npm run test:visual
npm run layout:report
```

## 5. Adding Another Deployment Target (e.g. Vercel)

Because `src/core/` uses only Web Standard APIs (`fetch`, `crypto.subtle`, `URLSearchParams`) and Hono:
1. Create `src/adapters/vercel/redis-store.ts` implementing `PluginStore` from `src/core/store.ts` (e.g. using Upstash Redis).
2. Create `api/[[...route]].ts` calling `handle(createApp({ config, store }))` from `hono/vercel`.
3. Reuse the exact same unit, lifecycle, and visual test suites.
