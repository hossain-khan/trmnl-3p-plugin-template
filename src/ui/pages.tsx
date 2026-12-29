import type { PluginInstallation } from "../core/trmnl/types.js";
import { DebugInspector, type SettingsDebugContext } from "./DebugInspector.js";
import { Layout } from "./Layout.js";

export type { SettingsDebugContext };

const UNIT_OPTIONS = ["", "%", "ms", "req/m", "pts"] as const;
const TTL_OPTIONS = [
  { value: 0, label: "No server cache (fetch every refresh)" },
  { value: 5, label: "5 minutes (recommended)" },
  { value: 15, label: "15 minutes" },
  { value: 60, label: "60 minutes (lowest upstream load)" },
] as const;

export interface SettingsPageProps {
  pluginName: string;
  trmnlBaseUrl: string;
  installation: PluginInstallation;
  saved?: boolean;
  debug?: SettingsDebugContext;
  nonce?: string;
}

export function SettingsPage({
  pluginName,
  trmnlBaseUrl,
  installation,
  saved,
  debug,
  nonce,
}: SettingsPageProps) {
  const { preferences, firstName, pluginSettingId, userUuid, timeZoneIana } = installation;
  const base = trmnlBaseUrl.replace(/\/+$/, "");
  const backUrl = pluginSettingId
    ? `${base}/plugin_settings/${pluginSettingId}/edit`
    : `${base}/plugins`;

  return (
    <Layout title={`${pluginName} — Settings`}>
      <h1>{pluginName} Settings</h1>
      <p class="muted">
        {firstName ? (
          <>
            Signed in via TRMNL as <strong>{firstName}</strong>
          </>
        ) : (
          "Signed in via TRMNL"
        )}{" "}
        &middot; Timezone: <code>{timeZoneIana}</code>
      </p>

      {saved && (
        <div class="banner banner-success">
          Preferences saved. Your next TRMNL refresh will use the updated settings.
        </div>
      )}

      <form class="card" method="post" action="/settings">
        <div class="field">
          <label class="field-label" for="custom_title">
            Custom Title
          </label>
          <input
            id="custom_title"
            name="custom_title"
            type="text"
            maxlength={40}
            value={preferences.customTitle}
            placeholder="Leave blank to use TRMNL instance name"
          />
          <span class="hint">Displayed in the bottom title bar across all 4 layouts.</span>
        </div>

        <div class="field">
          <label class="field-label" for="status_note">
            Status / Focus Note
          </label>
          <textarea
            id="status_note"
            name="status_note"
            maxlength={160}
            placeholder="Optional custom status message shown beneath your hero metric"
          >
            {preferences.statusNote}
          </textarea>
          <span class="hint">
            Third-party plugin feature: stored on your server per instance and rendered on full
            &amp; half-vertical views.
          </span>
        </div>

        <div class="field">
          <label class="field-label" for="metric_unit">
            Metric Unit Suffix
          </label>
          <select id="metric_unit" name="metric_unit">
            {UNIT_OPTIONS.map((unit) => (
              <option value={unit} selected={preferences.metricUnit === unit}>
                {unit === "" ? "None (raw value)" : unit}
              </option>
            ))}
          </select>
        </div>

        <div class="field">
          <label class="field-label" for="cache_ttl_minutes">
            Server Cache / Throttle Window
          </label>
          <select id="cache_ttl_minutes" name="cache_ttl_minutes">
            {TTL_OPTIONS.map((opt) => (
              <option value={opt.value} selected={preferences.cacheTtlMinutes === opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <span class="hint">
            Third-party plugin feature: caches upstream fetches in Workers KV to stay fast and keep
            API costs low.
          </span>
        </div>

        <div class="field">
          <label class="checkbox-row">
            <input
              type="checkbox"
              name="show_details"
              value="true"
              checked={preferences.showDetails}
            />
            <span>
              <strong>Show trend chart &amp; secondary metrics</strong>
              <span class="hint">Uncheck for a minimal hero-only display.</span>
            </span>
          </label>
        </div>

        <div class="field">
          <label class="checkbox-row">
            <input
              type="checkbox"
              name="show_greeting"
              value="true"
              checked={preferences.showGreeting}
            />
            <span>
              <strong>Personalize with my TRMNL first name</strong>
              <span class="hint">
                Third-party plugin feature: uses your TRMNL profile name in the title bar.
              </span>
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
          <a class="btn btn-secondary" href={backUrl}>
            Back to TRMNL
          </a>
        </div>
      </form>

      {debug && <DebugInspector installation={installation} debug={debug} nonce={nonce} />}

      <p class="meta-footer">
        Instance UUID: <code>{userUuid ?? "pending"}</code> &middot;{" "}
        <a href="/docs">Setup &amp; Privacy Guide</a> &middot; <a href="/support">Support</a>
      </p>
    </Layout>
  );
}

export interface HomePageProps {
  pluginName: string;
  pluginDescription: string;
  trmnlBaseUrl: string;
}

export function HomePage({ pluginName, pluginDescription, trmnlBaseUrl }: HomePageProps) {
  const base = trmnlBaseUrl.replace(/\/+$/, "");

  return (
    <Layout title={pluginName}>
      <h1>{pluginName}</h1>
      <p class="muted">{pluginDescription}</p>

      <div class="card">
        <h2>About This TRMNL Plugin</h2>
        <p>
          This is a <strong>TRMNL Third Party (OAuth2)</strong> plugin powered by Cloudflare Workers
          and Hono. It delivers live, customizable e-ink screens across all four TRMNL playlist
          layouts (Full, Half Horizontal, Half Vertical, and Quadrant).
        </p>

        <h2>Highlights</h2>
        <ul>
          <li>
            <strong>All 4 TRMNL Layouts</strong>: Built with TRMNL Framework 3.4 for crisp rendering
            on OG, TRMNL X, Frame, and BYOD displays.
          </li>
          <li>
            <strong>Per-Instance Settings</strong>: Customize your title, status note, units,
            greeting, and cache window directly from TRMNL&apos;s <strong>Configure</strong>{" "}
            button.
          </li>
          <li>
            <strong>Fast &amp; Privacy-First</strong>: Server-side Workers KV caching keeps screen
            refreshes fast, email addresses are never stored, and uninstalling removes all user
            data.
          </li>
        </ul>

        <h2>Public Endpoints</h2>
        <dl class="kv-list">
          <dt>Setup Guide</dt>
          <dd>
            <a href="/docs">
              <code>/docs</code>
            </a>{" "}
            &mdash; Installation, preferences, and privacy details
          </dd>
          <dt>Support</dt>
          <dd>
            <a href="/support">
              <code>/support</code>
            </a>{" "}
            &mdash; FAQ, troubleshooting, and contact channels
          </dd>
          <dt>Service Health</dt>
          <dd>
            <a href="/health">
              <code>/health</code>
            </a>{" "}
            &mdash; JSON uptime check
          </dd>
        </dl>

        <div class="actions">
          <a class="btn btn-primary" href="/docs">
            Setup Guide
          </a>
          <a class="btn btn-secondary" href="/support">
            Support
          </a>
          <a class="btn btn-secondary" href={`${base}/plugins`}>
            Open TRMNL Marketplace
          </a>
        </div>
      </div>

      <p class="meta-footer">
        <a href="/docs">Setup &amp; Privacy Guide</a> &middot; <a href="/support">Support</a>{" "}
        &middot; <a href="/health">Health Check</a>
      </p>
    </Layout>
  );
}

export interface DocsPageProps {
  pluginName: string;
  pluginDescription: string;
}

export function DocsPage({ pluginName, pluginDescription }: DocsPageProps) {
  return (
    <Layout title={`${pluginName} — Setup Guide`}>
      <h1>{pluginName} — Setup Guide</h1>
      <p class="muted">{pluginDescription}</p>

      <div class="card">
        <h2>1. Installing on TRMNL</h2>
        <ol>
          <li>
            Install this plugin from the TRMNL Plugin Marketplace and click <strong>Save</strong> on
            the new instance screen.
          </li>
          <li>
            Open your plugin instance settings in TRMNL and click <strong>Configure</strong> to
            customize your preferences.
          </li>
          <li>
            Add the plugin to your TRMNL Playlist as a Full, Half Horizontal, Half Vertical, or
            Quadrant mashup.
          </li>
        </ol>

        <h2>2. Configurable Preferences</h2>
        <ul>
          <li>
            <strong>Custom Title</strong>: Override the title bar text.
          </li>
          <li>
            <strong>Status / Focus Note</strong>: Display a personal note beneath the primary
            metric.
          </li>
          <li>
            <strong>Metric Unit &amp; Details Toggle</strong>: Control formatting and whether the
            trend chart and supporting metrics appear.
          </li>
          <li>
            <strong>Personalized Greeting</strong>: Optionally include your TRMNL first name in the
            title bar.
          </li>
          <li>
            <strong>Server Cache Window</strong>: Control how long upstream data is cached on the
            server.
          </li>
        </ul>

        <h2>3. Data Privacy &amp; Uninstallation</h2>
        <p>
          We follow data minimization: this server stores only your TRMNL instance UUID, access
          token, first name (for optional greetings), timezone/locale, and your plugin preferences.
          Your email address is not stored. When you uninstall this plugin in TRMNL, our server
          receives the uninstall webhook and permanently deletes your record and cached data.
        </p>
      </div>

      <p class="meta-footer">
        Need help? Visit the <a href="/support">Support &amp; Troubleshooting</a> page.
      </p>
    </Layout>
  );
}

export interface SupportPageProps {
  pluginName: string;
  pluginDescription: string;
  trmnlBaseUrl: string;
}

const SUPPORT_FAQ = [
  {
    q: "My TRMNL screen hasn't updated after I changed settings",
    a: "Click 'Save & Force Refresh on TRMNL' on the Settings page to bust the server cache and trigger an immediate refresh. Note that TRMNL devices also follow their configured refresh cadence.",
  },
  {
    q: "I see 'Session Expired' when opening Settings",
    a: "TRMNL management links are signed RS256 JWTs that expire after 2 minutes. Return to your TRMNL dashboard and click Configure on your plugin instance to start a fresh session.",
  },
  {
    q: "How do I completely remove my data?",
    a: "Delete the plugin instance inside TRMNL. TRMNL automatically sends an uninstall webhook to this server, which permanently deletes your installation record and cached metrics.",
  },
] as const;

export function SupportPage({ pluginName, pluginDescription, trmnlBaseUrl }: SupportPageProps) {
  const base = trmnlBaseUrl.replace(/\/+$/, "");

  return (
    <Layout title={`${pluginName} — Support`}>
      <h1>{pluginName} — Support</h1>
      <p class="muted">{pluginDescription}</p>

      <div class="card">
        <div class="banner banner-info">
          <strong>Demo Support Page (Hono JSX)</strong>
          <br />
          Replace the fictional contact details below with your own email, status page, or issue
          tracker before publishing.
        </div>

        <h2>Contact &amp; Channels</h2>
        <dl class="kv-list">
          <dt>Email</dt>
          <dd>
            <code>support@example.invalid</code>
          </dd>
          <dt>Issue Tracker</dt>
          <dd>
            <code>https://github.com/example/trmnl-3p-plugin/issues</code>
          </dd>
          <dt>Response Target</dt>
          <dd>Within 2 business days (Mon&ndash;Fri, 09:00&ndash;17:00 UTC)</dd>
          <dt>Service Health</dt>
          <dd>
            <a href="/health">
              <code>/health</code> JSON status endpoint
            </a>
          </dd>
        </dl>

        <h2>Common Questions</h2>
        <div class="faq-list">
          {SUPPORT_FAQ.map((item) => (
            <details class="faq-item">
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>

        <h2>What to Include in a Bug Report</h2>
        <ul>
          <li>
            Your plugin <strong>Instance UUID</strong> (shown at the bottom of the Settings page).
          </li>
          <li>Your TRMNL device model (OG, TRMNL X, Frame, or BYOD) and orientation.</li>
          <li>The approximate UTC time of the issue and any error message shown.</li>
        </ul>

        <div class="actions">
          <a class="btn btn-primary" href="/docs">
            Read Setup Guide
          </a>
          <a class="btn btn-secondary" href={`${base}/plugins`}>
            Return to TRMNL
          </a>
        </div>
      </div>

      <p class="meta-footer">
        <a href="/docs">Setup &amp; Privacy Guide</a> &middot; <a href="/health">Health Check</a>
      </p>
    </Layout>
  );
}

export interface ErrorPageProps {
  pluginName: string;
  title: string;
  message: string;
  trmnlBaseUrl: string;
}

export function ErrorPage({ pluginName, title, message, trmnlBaseUrl }: ErrorPageProps) {
  const base = trmnlBaseUrl.replace(/\/+$/, "");

  return (
    <Layout title={`${pluginName} — ${title}`}>
      <h1>{pluginName}</h1>
      <div class="card">
        <div class="banner banner-error">
          <strong>{title}</strong>
          <br />
          {message}
        </div>
        <p class="muted">
          TRMNL management links expire after 2 minutes. Return to TRMNL and click{" "}
          <strong>Configure</strong> on your plugin instance to open a fresh session.
        </p>
        <div class="actions">
          <a class="btn btn-primary" href={`${base}/plugins`}>
            Return to TRMNL
          </a>
          <a class="btn btn-secondary" href="/support">
            Get Support
          </a>
        </div>
      </div>
    </Layout>
  );
}

export function renderHomePage(props: HomePageProps) {
  return <HomePage {...props} />;
}

export function renderSettingsPage(props: SettingsPageProps) {
  return <SettingsPage {...props} />;
}

export function renderDocsPage(props: DocsPageProps) {
  return <DocsPage {...props} />;
}

export function renderSupportPage(props: SupportPageProps) {
  return <SupportPage {...props} />;
}

export function renderErrorPage(props: ErrorPageProps) {
  return <ErrorPage {...props} />;
}
