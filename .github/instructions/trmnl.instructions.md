---
applyTo: "**"
---

# TRMNL Third Party Plugin — Copilot Instructions

Before modifying Liquid views in `src/views/` or server routes in `src/core/`, read `AGENTS.md` and `.claude/skills/trmnl/references/agent_prompt.md`.

Key rules:
- **3P Liquid scope**: Only `merge_variables` is available in `src/views/*.liquid` (no `trmnl.*` globals or `custom_fields_values`).
- **Framework 3.4**: No `<style>` blocks, no inline `style="..."` (except `.fill` width on `.progress-bar`), no emojis, and no `<div class="view">` wrapper.
- **3P OAuth & Webhooks**: Exchange `code` before redirecting on `/install`, handle HTTP 200 `{ error: true }`, verify RS256 JWKS (`sub`, `aud`, `exp`) on `/manage`, parse bracket-encoded form bodies on `/markup`, respond within 10s with all 4 layouts, and keep webhooks idempotent with minimal PII.
- **Verify**: Always run `npm run validate` (`tsc`, `check:markup`, `vitest`) and `npm run test:visual` (`./bin/trmnlp test --report report`) after changes.
