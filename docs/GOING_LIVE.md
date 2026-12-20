# Going Live — TRMNL Third Party Plugin Submission Guide

Official reference: [https://docs.trmnl.com/go/plugin-marketplace/going-live](https://docs.trmnl.com/go/plugin-marketplace/going-live)

> **Prerequisites:**
> - Creating a Third Party plugin requires the **Developer Edition** upgrade on your TRMNL account.
> - Publishing to the public marketplace is **not available during a BYOD free trial** (purchase a license first).

## 1. Register Your Plugin

Visit [https://trmnl.com/plugins/my/new](https://trmnl.com/plugins/my/new). Run `npm run register:print -- https://your-worker.your-subdomain.workers.dev` to print all 6 required URLs:

| Field | Value | Notes |
|---|---|---|
| **Name** | Your plugin name | Branded title or concise label |
| **Description** | ≤ 35 characters | Differentiates your plugin in the directory |
| **Icon** | `assets/icon.png` or `assets/icon.svg` | 512×512px recommended |
| **No Screen Padding** | Checked / Unchecked | Removes outer screen padding in full view |
| **Category** | Up to 3 categories | Must be valid values from `https://trmnl.com/api/categories` |
| **Supported Refresh Interval** | 15m – 24h | Fastest refresh rate users are allowed to pick |
| **Installation URL** | `https://<host>/install` | Exchanges `code` before redirecting back |
| **Installation Success Webhook URL** | `https://<host>/webhook/installed` | Sent once, no retries |
| **Plugin Management URL** | `https://<host>/manage` | **Must NOT have a query string of its own** |
| **Plugin Markup URL** | `https://<host>/markup` | Public IP only (no `localhost` or private IPs) |
| **Uninstallation Webhook URL** | `https://<host>/webhook/uninstalled` | Sent once, no retries (`localhost` skipped) |
| **Knowledge Base URL** | `https://<host>/docs` | Linked from the plugin's settings page |

After saving, copy your **Client ID** and **Client Secret** from [https://trmnl.com/plugins/my](https://trmnl.com/plugins/my) and store them in Cloudflare Workers:

```bash
npx wrangler secret put TRMNL_CLIENT_ID
npx wrangler secret put TRMNL_CLIENT_SECRET
npx wrangler secret put SESSION_SECRET
```

## 2. End-to-End Verification Checklist (Before Submitting)

Use the **Install** button on your plugin card at `https://trmnl.com/plugins/my` (while status is `development`) to verify every flow against real TRMNL:

- [ ] **Install flow**: Clicking Install redirects to `/install`, exchanges `code`, returns to TRMNL's instance form, and clicking **Save** triggers `POST /webhook/installed` with a valid Bearer token.
- [ ] **Management UI**: Clicking **Configure** opens `/manage?uuid=...&jwt=...`, verifies the RS256 JWT against TRMNL's JWKS, redirects to `/settings`, saves preferences, and clicking **Save & Force Refresh on TRMNL** returns with `?force_refresh=true` and shows TRMNL's toast.
- [ ] **All 4 layouts render cleanly**: Verify Full, Half Horizontal, Half Vertical, and Quadrant mashups in your TRMNL playlist. Publishing requires HTML for **all** layouts.
- [ ] **Latency & timeouts**: `POST /markup` responds well under TRMNL's 10-second timeout (aim for < 2s with KV caching).
- [ ] **Uninstall flow**: Deleting the instance triggers `POST /webhook/uninstalled` and removes all user data from KV.
- [ ] **Local QA passes**: `npm run validate` and `npm run test:visual` pass with 0 failures, and `docs/layout-audit/` is updated for your plugin.
- [ ] **Privacy & PII**: Only necessary user fields are persisted; emails and tokens are never logged.

## 3. Submit for Review

1. Visit [https://trmnl.com/plugins/my](https://trmnl.com/plugins/my) and click **Submit for Review** on your plugin card (status changes from `development` to `in_review`).
2. Send the following email to **`team@trmnl.com`** from the same email address as your TRMNL account:

```text
Subject: Public plugin submission - {{ plugin name }}

Hi team,

Please review my plugin for the public marketplace:

Plugin ID: {{ visit My Plugins > click Edit, copy integer ID from URL }}
Owner Email: {{ must match the inbox you are sending from }}

Why should this plugin be public vs private? How does it help other users?
{{ Explain the value clearly; plugins aligned with calm/focus fit TRMNL's ethos best. }}

Video demonstration:
{{ Link to a short video (no audio required) showing the plugin being installed from scratch and configured. }}

How can we test this plugin works?
{{ Provide a demo login email/password if your plugin requires an external account, or explain how to test it directly after installing. }}

Will you promote TRMNL when this plugin is published? If so, how/where?
{{ e.g. blog post, GitHub README, social channels, newsletter }}

Thanks,
{{ your name }}
```
