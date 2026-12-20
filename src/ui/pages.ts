import type {
  CachedMetricSnapshot,
  LastMarkupCapture,
  PluginInstallation,
} from "../core/trmnl/types.js";

export interface SettingsDebugContext {
  origin: string;
  cachedData: CachedMetricSnapshot | null;
  lastMarkup: LastMarkupCapture | null;
  mergeVariablesPreview: Record<string, unknown>;
}

function maskToken(token: string): string {
  if (token.length <= 10) return "••••••••";
  return `${token.slice(0, 4)}••••${token.slice(-4)}`;
}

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

    /* Collapsible Debug Inspector */
    .debug-card { padding: 0; overflow: hidden; }
    .debug-toggle {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 1rem 1.25rem;
      background: transparent;
      color: inherit;
      border: 0;
      border-radius: 0;
      text-align: left;
      cursor: pointer;
    }
    .debug-toggle:hover { background: rgba(100, 116, 139, 0.08); }
    .debug-toggle-left { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
    .debug-pill {
      font-size: 0.72rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 0.18rem 0.5rem;
      border-radius: 999px;
      background: #e0e7ff;
      color: #3730a3;
    }
    .debug-chevron {
      width: 18px;
      height: 18px;
      flex-shrink: 0;
      transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .debug-toggle[aria-expanded="true"] .debug-chevron { transform: rotate(180deg); }
    .debug-collapse {
      display: grid;
      grid-template-rows: 0fr;
      opacity: 0;
      transition: grid-template-rows 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease;
    }
    .debug-collapse[data-open="true"] {
      grid-template-rows: 1fr;
      opacity: 1;
    }
    .debug-collapse-inner { overflow: hidden; }
    .debug-body {
      padding: 0 1.25rem 1.25rem;
      border-top: 1px solid #e5e7eb;
    }
    .debug-section { margin-top: 1.1rem; }
    .debug-section-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.4rem;
    }
    .debug-section h3 {
      margin: 0;
      font-size: 0.85rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #6b7280;
    }
    .flow-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
      gap: 0.5rem;
    }
    .flow-step {
      padding: 0.55rem 0.7rem;
      border-radius: 8px;
      border: 1px solid #e5e7eb;
      background: #f9fafb;
      font-size: 0.8rem;
    }
    .flow-step strong { display: block; font-size: 0.82rem; margin-bottom: 0.15rem; }
    .kv-list {
      display: grid;
      grid-template-columns: minmax(120px, 165px) 1fr;
      gap: 0.35rem 0.75rem;
      font-size: 0.84rem;
      margin: 0;
    }
    .kv-list dt { color: #6b7280; font-weight: 600; }
    .kv-list dd { margin: 0; word-break: break-word; }
    pre.debug-pre {
      margin: 0;
      padding: 0.75rem 0.9rem;
      border-radius: 8px;
      background: #f3f4f6;
      color: #111827;
      font-size: 0.78rem;
      line-height: 1.45;
      overflow-x: auto;
      border: 1px solid #e5e7eb;
    }
    .copy-btn {
      font-size: 0.75rem;
      padding: 0.25rem 0.6rem;
      border-radius: 6px;
      font-weight: 600;
    }
    @media (prefers-reduced-motion: reduce) {
      .debug-chevron, .debug-collapse { transition: none; }
    }
    @media (prefers-color-scheme: dark) {
      body { color: #f3f4f6; background: #0f172a; }
      .card { background: #1e293b; border-color: #334155; }
      input[type="text"], textarea, select { background: #0f172a; color: #f3f4f6; border-color: #475569; }
      .muted, .hint, .meta-footer, .debug-section h3, .kv-list dt { color: #94a3b8; }
      .btn-primary { background: #f8fafc; color: #0f172a; }
      .btn-secondary { background: #334155; color: #f3f4f6; border-color: #475569; }
      .banner-success { background: #064e3b; color: #a7f3d0; border-color: #065f46; }
      .banner-error { background: #7f1d1d; color: #fecaca; border-color: #991b1b; }
      code { background: #334155; color: #f3f4f6; }
      .debug-pill { background: #312e81; color: #c7d2fe; }
      .debug-body { border-top-color: #334155; }
      .flow-step { background: #0f172a; border-color: #334155; }
      pre.debug-pre { background: #0f172a; color: #e2e8f0; border-color: #334155; }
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
  debug?: SettingsDebugContext;
}): string {
  const { pluginName, trmnlBaseUrl, installation, saved, debug } = params;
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

  ${debug ? renderDebugInspector(installation, debug) : ""}

  <p class="meta-footer">
    Instance UUID: <code>${escapeHtml(userUuid ?? "pending")}</code> &middot;
    <a href="/docs">Setup &amp; Privacy Guide</a>
  </p>`;

  return layoutShell(`${pluginName} — Settings`, body);
}

function renderDebugInspector(
  installation: PluginInstallation,
  debug: SettingsDebugContext,
): string {
  const maskedToken = maskToken(installation.accessToken);
  const safeInstallation = {
    accessToken: maskedToken,
    userUuid: installation.userUuid,
    pluginSettingId: installation.pluginSettingId,
    trmnlUserId: installation.trmnlUserId ?? null,
    fullName: installation.fullName ?? null,
    firstName: installation.firstName,
    lastName: installation.lastName ?? null,
    email: installation.emailReceived
      ? "(received on install webhook; omitted from storage for privacy)"
      : "(not provided)",
    locale: installation.locale,
    timeZoneLabel: installation.timeZoneLabel ?? null,
    timeZoneIana: installation.timeZoneIana,
    utcOffset: installation.utcOffset,
    installedAt: installation.installedAt,
    updatedAt: installation.updatedAt,
    lastSeenAt: installation.lastSeenAt,
    preferences: installation.preferences,
  };

  const cacheStatus = debug.cachedData
    ? `Warm (fetched ${new Date(debug.cachedData.fetchedAt).toISOString()})`
    : "Cold (next /markup refresh will fetch & cache)";

  const trmnlMarkupFallback = {
    _note: "No live POST /markup captured yet — trigger a refresh on TRMNL to capture the real incoming request.",
    method: "POST",
    path: "/markup",
    headers: {
      authorization: `Bearer ${maskedToken}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    rawFormParams: {
      user_uuid: installation.userUuid ?? "<uuid>",
      "trmnl[device][width]": "800",
      "trmnl[device][height]": "480",
      "trmnl[device][orientation]": "landscape",
      "trmnl[plugin_settings][instance_name]": "<instance_name>",
    },
    userUuid: installation.userUuid ?? "<uuid>",
    trmnl: {
      user: {
        id: installation.trmnlUserId ?? "<id>",
        name: installation.fullName ?? "<name>",
        first_name: installation.firstName ?? "<first_name>",
        last_name: installation.lastName ?? "<last_name>",
        locale: installation.locale,
        time_zone: installation.timeZoneLabel ?? "<time_zone>",
        time_zone_iana: installation.timeZoneIana,
        utc_offset: String(installation.utcOffset),
      },
      device: {
        friendly_id: "<friendly_id>",
        width: "800",
        height: "480",
        orientation: "landscape",
        percent_charged: "<battery %>",
        wifi_strength: "<wifi>",
      },
      system: { timestamp_utc: "<unix_ts>" },
      plugin_settings: { instance_name: "<instance_name>" },
    },
  };

  const lastMarkupPayload = debug.lastMarkup ?? trmnlMarkupFallback;
  const lastMarkupTitle = debug.lastMarkup
    ? `5. Live Payload from Last <code>POST /markup</code> (${escapeHtml(debug.lastMarkup.receivedAt)})`
    : "5. Expected <code>POST /markup</code> Payload from TRMNL (awaiting first refresh)";

  const debugBundleJson = JSON.stringify(
    {
      installation: safeInstallation,
      cache: debug.cachedData
        ? { status: "warm", fetchedAt: new Date(debug.cachedData.fetchedAt).toISOString() }
        : { status: "cold" },
      last_markup_received: debug.lastMarkup,
      merge_variables_preview: debug.mergeVariablesPreview,
    },
    null,
    2,
  );

  return `
  <section class="card debug-card" aria-label="Developer Debug Inspector">
    <button type="button" class="debug-toggle" id="debug-toggle" aria-expanded="false" aria-controls="debug-panel">
      <span class="debug-toggle-left">
        <span class="debug-pill">Template Debug</span>
        <strong>TRMNL 3P Flow &amp; Live Data Inspector</strong>
      </span>
      <svg class="debug-chevron" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M5 7.5l5 5 5-5"/>
      </svg>
    </button>

    <div class="debug-collapse" id="debug-panel" data-open="false">
      <div class="debug-collapse-inner">
        <div class="debug-body">
          <div class="debug-section">
            <div class="debug-section-head">
              <h3>1. TRMNL Third Party Lifecycle</h3>
            </div>
            <div class="flow-grid">
              <div class="flow-step">
                <strong>1. Install OAuth</strong>
                <code>GET /install</code><br>Exchanges <code>code</code> for permanent token, redirects back to TRMNL.
              </div>
              <div class="flow-step">
                <strong>2. Install Webhook</strong>
                <code>POST /webhook/installed</code><br>Saves user UUID, setting ID, name, tz, and locale in KV.
              </div>
              <div class="flow-step">
                <strong>3. Manage (This UI)</strong>
                <code>GET /manage</code> &rarr; <code>/settings</code><br>Verifies RS256 JWKS JWT, sets HttpOnly session cookie.
              </div>
              <div class="flow-step">
                <strong>4. Screen Render</strong>
                <code>POST /markup</code><br>Returns all 4 Liquid layouts + <code>merge_variables</code> (&lt;10s).
              </div>
              <div class="flow-step">
                <strong>5. Uninstall Webhook</strong>
                <code>POST /webhook/uninstalled</code><br>Deletes installation &amp; cache keys from Workers KV.
              </div>
            </div>
          </div>

          <div class="debug-section">
            <div class="debug-section-head">
              <h3>2. Cloudflare Workers KV State</h3>
            </div>
            <dl class="kv-list">
              <dt>Worker Origin</dt>
              <dd><code>${escapeHtml(debug.origin)}</code></dd>
              <dt>Token Key</dt>
              <dd><code>install:token:${escapeHtml(maskedToken)}</code></dd>
              <dt>UUID Key</dt>
              <dd><code>install:uuid:${escapeHtml(installation.userUuid ?? "pending")}</code></dd>
              <dt>Cache Key</dt>
              <dd><code>cache:data:${escapeHtml(installation.userUuid ?? "pending")}</code> &mdash; ${escapeHtml(cacheStatus)}</dd>
              <dt>Installed At</dt>
              <dd>${escapeHtml(installation.installedAt)}</dd>
              <dt>Last Updated</dt>
              <dd>${escapeHtml(installation.updatedAt)}</dd>
            </dl>
          </div>

          <div class="debug-section">
            <div class="debug-section-head">
              <h3>3. Stored Installation &amp; Preferences (PII-Minimized)</h3>
              <button type="button" class="btn-secondary copy-btn" id="copy-debug-btn">Copy Debug JSON</button>
            </div>
            <pre class="debug-pre" id="debug-json-pre">${escapeHtml(JSON.stringify(safeInstallation, null, 2))}</pre>
          </div>

          <div class="debug-section">
            <div class="debug-section-head">
              <h3>4. Live <code>merge_variables</code> Sent to TRMNL Liquid</h3>
            </div>
            <p class="hint" style="margin:0 0 0.45rem;">In 3P plugins, Liquid views ONLY see <code>merge_variables</code> (not <code>trmnl.*</code> globals). Saving preferences updates this payload immediately.</p>
            <pre class="debug-pre">${escapeHtml(JSON.stringify(debug.mergeVariablesPreview, null, 2))}</pre>
          </div>

          <div class="debug-section">
            <div class="debug-section-head">
              <h3>${lastMarkupTitle}</h3>
            </div>
            <p class="hint" style="margin:0 0 0.45rem;">Parsed from TRMNL's form-encoded <code>trmnl[...]</code> bracket params (includes <code>user</code>, <code>device</code>, <code>system</code>, and <code>plugin_settings</code>).</p>
            <pre class="debug-pre">${escapeHtml(JSON.stringify(lastMarkupPayload, null, 2))}</pre>
          </div>
        </div>
      </div>
    </div>
  </section>

  <script>
    (function () {
      var btn = document.getElementById("debug-toggle");
      var panel = document.getElementById("debug-panel");
      if (btn && panel) {
        btn.addEventListener("click", function () {
          var open = btn.getAttribute("aria-expanded") === "true";
          btn.setAttribute("aria-expanded", String(!open));
          panel.setAttribute("data-open", String(!open));
        });
      }
      var copyBtn = document.getElementById("copy-debug-btn");
      var fullPayload = ${JSON.stringify(debugBundleJson).replace(/</g, "\\u003c")};
      if (copyBtn && navigator.clipboard) {
        copyBtn.addEventListener("click", function () {
          navigator.clipboard.writeText(fullPayload).then(function () {
            copyBtn.textContent = "Copied!";
            setTimeout(function () { copyBtn.textContent = "Copy Debug JSON"; }, 1800);
          });
        });
      }
    })();
  </script>`;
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
