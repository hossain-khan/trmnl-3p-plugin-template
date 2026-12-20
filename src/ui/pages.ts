import type { PluginInstallation } from "../core/trmnl/types.js";

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function layoutShell(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    :root { color-scheme: light dark; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      max-width: 680px;
      margin: 0 auto;
      padding: 2rem 1.25rem 4rem;
      line-height: 1.55;
      color: #111827;
      background: #f9fafb;
    }
    .card {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      padding: 1.5rem;
      margin-top: 1.25rem;
    }
    h1 { font-size: 1.5rem; margin: 0 0 0.25rem; }
    h2 { font-size: 1.125rem; margin: 1.25rem 0 0.5rem; }
    .muted { color: #6b7280; font-size: 0.9rem; }
    .field { margin-bottom: 1.15rem; }
    label.field-label { display: block; font-weight: 600; margin-bottom: 0.35rem; font-size: 0.95rem; }
    input[type="text"], textarea, select {
      width: 100%;
      padding: 0.55rem 0.75rem;
      border: 1px solid #d1d5db;
      border-radius: 8px;
      font: inherit;
      color: #111827;
      background: #ffffff;
    }
    textarea { min-height: 76px; resize: vertical; }
    .checkbox-row {
      display: flex;
      align-items: flex-start;
      gap: 0.6rem;
      cursor: pointer;
    }
    .checkbox-row input { margin-top: 0.25rem; width: 1rem; height: 1rem; }
    .hint { display: block; font-size: 0.82rem; color: #6b7280; margin-top: 0.25rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1.5rem; }
    button, .btn {
      display: inline-block;
      padding: 0.6rem 1.1rem;
      border-radius: 8px;
      font: inherit;
      font-weight: 600;
      text-decoration: none;
      cursor: pointer;
      border: 1px solid transparent;
    }
    .btn-primary { background: #111827; color: #ffffff; }
    .btn-secondary { background: #ffffff; color: #111827; border-color: #d1d5db; }
    .banner {
      padding: 0.75rem 1rem;
      border-radius: 8px;
      margin-bottom: 1rem;
      font-size: 0.92rem;
    }
    .banner-success { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
    .banner-error { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
    code { background: #f3f4f6; color: #111827; padding: 0.12rem 0.35rem; border-radius: 4px; font-size: 0.88em; }
    .meta-footer { margin-top: 1.5rem; font-size: 0.8rem; color: #6b7280; }
    .meta-footer a { color: inherit; }
    @media (prefers-color-scheme: dark) {
      body { color: #f3f4f6; background: #0f172a; }
      .card { background: #1e293b; border-color: #334155; }
      input[type="text"], textarea, select { background: #0f172a; color: #f3f4f6; border-color: #475569; }
      .muted, .hint, .meta-footer { color: #94a3b8; }
      .btn-primary { background: #f8fafc; color: #0f172a; }
      .btn-secondary { background: #334155; color: #f3f4f6; border-color: #475569; }
      .banner-success { background: #064e3b; color: #a7f3d0; border-color: #065f46; }
      .banner-error { background: #7f1d1d; color: #fecaca; border-color: #991b1b; }
      code { background: #334155; color: #f3f4f6; }
    }
  </style>
</head>
<body>
${body}
</body>
</html>`;
}

export function renderSettingsPage(params: {
  pluginName: string;
  trmnlBaseUrl: string;
  installation: PluginInstallation;
  saved?: boolean;
}): string {
  const { pluginName, trmnlBaseUrl, installation, saved } = params;
  const { preferences, firstName, pluginSettingId, userUuid, timeZoneIana } = installation;

  const backUrl = pluginSettingId
    ? `${trmnlBaseUrl.replace(/\/+$/, "")}/plugin_settings/${pluginSettingId}/edit`
    : `${trmnlBaseUrl.replace(/\/+$/, "")}/plugins`;

  const greetingLine = firstName
    ? `Signed in via TRMNL as <strong>${escapeHtml(firstName)}</strong>`
    : "Signed in via TRMNL";

  const unitOptions = ["", "%", "ms", "req/m", "pts"];
  const ttlOptions = [
    { value: 0, label: "No server cache (fetch every refresh)" },
    { value: 5, label: "5 minutes (recommended)" },
    { value: 15, label: "15 minutes" },
    { value: 60, label: "60 minutes (lowest upstream load)" },
  ];

  const body = `
  <h1>${escapeHtml(pluginName)} Settings</h1>
  <p class="muted">${greetingLine} &middot; Timezone: <code>${escapeHtml(timeZoneIana)}</code></p>

  ${saved ? '<div class="banner banner-success">Preferences saved. Your next TRMNL refresh will use the updated settings.</div>' : ""}

  <form class="card" method="POST" action="/settings">
    <div class="field">
      <label class="field-label" for="custom_title">Custom Title</label>
      <input id="custom_title" name="custom_title" type="text" maxlength="40"
             value="${escapeHtml(preferences.customTitle)}"
             placeholder="Leave blank to use TRMNL instance name">
      <span class="hint">Displayed in the bottom title bar across all 4 layouts.</span>
    </div>

    <div class="field">
      <label class="field-label" for="status_note">Status / Focus Note</label>
      <textarea id="status_note" name="status_note" maxlength="160"
                placeholder="Optional custom status message shown beneath your hero metric">${escapeHtml(preferences.statusNote)}</textarea>
      <span class="hint">Third-party plugin feature: stored on your server per instance and rendered on full &amp; half-vertical views.</span>
    </div>

    <div class="field">
      <label class="field-label" for="metric_unit">Metric Unit Suffix</label>
      <select id="metric_unit" name="metric_unit">
        ${unitOptions
          .map(
            (unit) =>
              `<option value="${escapeHtml(unit)}"${preferences.metricUnit === unit ? " selected" : ""}>${unit === "" ? "None (raw value)" : escapeHtml(unit)}</option>`,
          )
          .join("")}
      </select>
    </div>

    <div class="field">
      <label class="field-label" for="cache_ttl_minutes">Server Cache / Throttle Window</label>
      <select id="cache_ttl_minutes" name="cache_ttl_minutes">
        ${ttlOptions
          .map(
            (opt) =>
              `<option value="${opt.value}"${preferences.cacheTtlMinutes === opt.value ? " selected" : ""}>${escapeHtml(opt.label)}</option>`,
          )
          .join("")}
      </select>
      <span class="hint">Third-party plugin feature: caches upstream fetches in Workers KV to stay fast and keep API costs low.</span>
    </div>

    <div class="field">
      <label class="checkbox-row">
        <input type="checkbox" name="show_details" value="true"${preferences.showDetails ? " checked" : ""}>
        <span>
          <strong>Show trend chart &amp; secondary metrics</strong>
          <span class="hint">Uncheck for a minimal hero-only display.</span>
        </span>
      </label>
    </div>

    <div class="field">
      <label class="checkbox-row">
        <input type="checkbox" name="show_greeting" value="true"${preferences.showGreeting ? " checked" : ""}>
        <span>
          <strong>Personalize with my TRMNL first name</strong>
          <span class="hint">Third-party plugin feature: uses your TRMNL profile name in the title bar.</span>
        </span>
      </label>
    </div>

    <div class="actions">
      <button class="btn-primary" type="submit" name="return_to_trmnl" value="true">
        Save &amp; Force Refresh on TRMNL
      </button>
      <button class="btn-secondary" type="submit" name="return_to_trmnl" value="false">
        Save Only
      </button>
      <a class="btn btn-secondary" href="${escapeHtml(backUrl)}">Back to TRMNL</a>
    </div>
  </form>

  <p class="meta-footer">
    Instance UUID: <code>${escapeHtml(userUuid ?? "pending")}</code> &middot;
    <a href="/docs">Setup &amp; Privacy Guide</a>
  </p>`;

  return layoutShell(`${pluginName} — Settings`, body);
}

export function renderDocsPage(params: {
  pluginName: string;
  pluginDescription: string;
}): string {
  const { pluginName, pluginDescription } = params;
  const body = `
  <h1>${escapeHtml(pluginName)} — Setup Guide</h1>
  <p class="muted">${escapeHtml(pluginDescription)}</p>

  <div class="card">
    <h2>1. Installing on TRMNL</h2>
    <ol>
      <li>Install this plugin from the TRMNL Plugin Marketplace and click <strong>Save</strong> on the new instance screen.</li>
      <li>Open your plugin instance settings in TRMNL and click <strong>Configure</strong> to customize your preferences.</li>
      <li>Add the plugin to your TRMNL Playlist as a Full, Half Horizontal, Half Vertical, or Quadrant mashup.</li>
    </ol>

    <h2>2. Configurable Preferences</h2>
    <ul>
      <li><strong>Custom Title</strong>: Override the title bar text.</li>
      <li><strong>Status / Focus Note</strong>: Display a personal note beneath the primary metric.</li>
      <li><strong>Metric Unit &amp; Details Toggle</strong>: Control formatting and whether the trend chart and supporting metrics appear.</li>
      <li><strong>Personalized Greeting</strong>: Optionally include your TRMNL first name in the title bar.</li>
      <li><strong>Server Cache Window</strong>: Control how long upstream data is cached on the server.</li>
    </ul>

    <h2>3. Data Privacy &amp; Uninstallation</h2>
    <p>
      We follow data minimization: this server stores only your TRMNL instance UUID, access token,
      first name (for optional greetings), timezone/locale, and your plugin preferences. Your email
      address is not stored. When you uninstall this plugin in TRMNL, our server receives the
      uninstall webhook and permanently deletes your record and cached data.
    </p>
  </div>`;

  return layoutShell(`${pluginName} — Setup Guide`, body);
}

export function renderErrorPage(params: {
  pluginName: string;
  title: string;
  message: string;
  trmnlBaseUrl: string;
}): string {
  const { pluginName, title, message, trmnlBaseUrl } = params;
  const body = `
  <h1>${escapeHtml(pluginName)}</h1>
  <div class="card">
    <div class="banner banner-error"><strong>${escapeHtml(title)}</strong><br>${escapeHtml(message)}</div>
    <p class="muted">
      TRMNL management links expire after 2 minutes. Return to TRMNL and click
      <strong>Configure</strong> on your plugin instance to open a fresh session.
    </p>
    <div class="actions">
      <a class="btn btn-primary" href="${escapeHtml(trmnlBaseUrl)}/plugins">Return to TRMNL</a>
    </div>
  </div>`;

  return layoutShell(`${pluginName} — ${title}`, body);
}
