import { raw } from "hono/html";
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

export function DebugInspector({
  installation,
  debug,
  nonce,
}: {
  installation: PluginInstallation;
  debug: SettingsDebugContext;
  nonce?: string;
}) {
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
    _note:
      "No live POST /markup captured yet — trigger a refresh on TRMNL to capture the real incoming request.",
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

  const inlineScript = `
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
  `;

  return (
    <>
      <section class="card debug-card" aria-label="Developer Debug Inspector">
        <button
          type="button"
          class="debug-toggle"
          id="debug-toggle"
          aria-expanded="false"
          aria-controls="debug-panel"
        >
          <span class="debug-toggle-left">
            <span class="debug-pill">Template Debug</span>
            <strong>TRMNL 3P Flow &amp; Live Data Inspector</strong>
          </span>
          <svg
            class="debug-chevron"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M5 7.5l5 5 5-5" />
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
                    <code>GET /install</code>
                    <br />
                    Exchanges <code>code</code> for permanent token, redirects back to TRMNL.
                  </div>
                  <div class="flow-step">
                    <strong>2. Install Webhook</strong>
                    <code>POST /webhook/installed</code>
                    <br />
                    Saves user UUID, setting ID, name, tz, and locale in KV.
                  </div>
                  <div class="flow-step">
                    <strong>3. Manage (This UI)</strong>
                    <code>GET /manage</code> &rarr; <code>/settings</code>
                    <br />
                    Verifies RS256 JWKS JWT, sets HttpOnly session cookie.
                  </div>
                  <div class="flow-step">
                    <strong>4. Screen Render</strong>
                    <code>POST /markup</code>
                    <br />
                    Returns all 4 Liquid layouts + <code>merge_variables</code> (&lt;10s).
                  </div>
                  <div class="flow-step">
                    <strong>5. Uninstall Webhook</strong>
                    <code>POST /webhook/uninstalled</code>
                    <br />
                    Deletes installation &amp; cache keys from Workers KV.
                  </div>
                </div>
              </div>

              <div class="debug-section">
                <div class="debug-section-head">
                  <h3>2. Cloudflare Workers KV State</h3>
                </div>
                <dl class="kv-list">
                  <dt>Worker Origin</dt>
                  <dd>
                    <code>{debug.origin}</code>
                  </dd>
                  <dt>Token Key</dt>
                  <dd>
                    <code>{`install:token:${maskedToken}`}</code>
                  </dd>
                  <dt>UUID Key</dt>
                  <dd>
                    <code>{`install:uuid:${installation.userUuid ?? "pending"}`}</code>
                  </dd>
                  <dt>Cache Key</dt>
                  <dd>
                    <code>{`cache:data:${installation.userUuid ?? "pending"}`}</code> &mdash;{" "}
                    {cacheStatus}
                  </dd>
                  <dt>Installed At</dt>
                  <dd>{installation.installedAt}</dd>
                  <dt>Last Updated</dt>
                  <dd>{installation.updatedAt}</dd>
                </dl>
              </div>

              <div class="debug-section">
                <div class="debug-section-head">
                  <h3>3. Stored Installation &amp; Preferences (PII-Minimized)</h3>
                  <button type="button" class="btn-secondary copy-btn" id="copy-debug-btn">
                    Copy Debug JSON
                  </button>
                </div>
                <pre class="debug-pre" id="debug-json-pre">
                  {JSON.stringify(safeInstallation, null, 2)}
                </pre>
              </div>

              <div class="debug-section">
                <div class="debug-section-head">
                  <h3>
                    4. Live <code>merge_variables</code> Sent to TRMNL Liquid
                  </h3>
                </div>
                <p class="hint hint-tight">
                  In 3P plugins, Liquid views ONLY see <code>merge_variables</code> (not{" "}
                  <code>trmnl.*</code> globals). Saving preferences updates this payload
                  immediately.
                </p>
                <pre class="debug-pre">{JSON.stringify(debug.mergeVariablesPreview, null, 2)}</pre>
              </div>

              <div class="debug-section">
                <div class="debug-section-head">
                  <h3>
                    {debug.lastMarkup ? (
                      <>
                        5. Live Payload from Last <code>POST /markup</code> (
                        {debug.lastMarkup.receivedAt})
                      </>
                    ) : (
                      <>
                        5. Expected <code>POST /markup</code> Payload from TRMNL (awaiting first
                        refresh)
                      </>
                    )}
                  </h3>
                </div>
                <p class="hint hint-tight">
                  Parsed from TRMNL&apos;s form-encoded <code>trmnl[...]</code> bracket params
                  (includes <code>user</code>, <code>device</code>, <code>system</code>, and{" "}
                  <code>plugin_settings</code>).
                </p>
                <pre class="debug-pre">{JSON.stringify(lastMarkupPayload, null, 2)}</pre>
              </div>
            </div>
          </div>
        </div>
      </section>
      <script nonce={nonce}>{raw(inlineScript)}</script>
    </>
  );
}
