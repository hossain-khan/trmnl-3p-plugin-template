import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { NONCE, secureHeaders } from "hono/secure-headers";
import { defaultMetricFetcher, loadMetricsWithCache, type MetricFetcher } from "./data.js";
import { buildMarkupResponse } from "./render.js";
import type { PluginStore } from "./store.js";
import { parseMarkupRequest } from "./trmnl/form.js";
import {
  JwtVerificationError,
  verifyManagementJwt,
  type JwksResolver,
} from "./trmnl/jwt.js";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  verifySessionToken,
} from "./trmnl/session.js";
import { exchangeInstallCode, TokenExchangeError } from "./trmnl/token.js";
import {
  DEFAULT_PREFERENCES,
  type AppConfig,
  type PluginInstallation,
  type TrmnlInstallWebhookBody,
  type TrmnlUninstallWebhookBody,
  type UserPreferences,
} from "./trmnl/types.js";
import {
  renderDocsPage,
  renderErrorPage,
  renderHomePage,
  renderSettingsPage,
  renderSupportPage,
} from "../ui/pages.js";

export interface AppDependencies {
  config: AppConfig;
  store: PluginStore;
  fetcher?: MetricFetcher;
  fetchImpl?: typeof fetch;
  jwks?: JwksResolver;
  nowMs?: () => number;
}

const ALLOWED_TTL_MINUTES = new Set([0, 5, 15, 60]);
const ALLOWED_UNITS = new Set(["", "%", "ms", "req/m", "pts"]);

function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match?.[1]?.trim() || null;
}

function isSafeRedirectUrl(rawUrl: string, trustedBaseUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const trusted = new URL(trustedBaseUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    return parsed.origin === trusted.origin;
  } catch {
    return false;
  }
}

function isApiPath(pathname: string): boolean {
  return pathname.startsWith("/webhook/") || pathname === "/markup" || pathname === "/health";
}

function maskBearerHeader(header: string): string {
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match?.[1]) return "••••";
  const tok = match[1].trim();
  if (tok.length <= 10) return "Bearer ••••••••";
  return `Bearer ${tok.slice(0, 4)}••••${tok.slice(-4)}`;
}

const CAPTURED_HEADER_ALLOWLIST = new Set([
  "authorization",
  "content-type",
  "content-length",
  "accept",
  "user-agent",
  "host",
]);

function captureSafeHeaders(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  req.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (!CAPTURED_HEADER_ALLOWLIST.has(lower)) return;
    out[lower] = lower === "authorization" ? maskBearerHeader(value) : value;
  });
  return out;
}

function captureRawFormParams(rawBody: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(rawBody).entries()) {
    out[k] = v;
  }
  return out;
}

function buildDevInstallation(token: string, nowIso: string): PluginInstallation {
  return {
    accessToken: token,
    userUuid: "00000000-0000-4000-8000-000000000000",
    pluginSettingId: 0,
    trmnlUserId: 0,
    fullName: "Local Developer",
    firstName: "Developer",
    lastName: null,
    emailReceived: false,
    locale: "en",
    timeZoneLabel: "UTC",
    timeZoneIana: "UTC",
    utcOffset: 0,
    preferences: { ...DEFAULT_PREFERENCES },
    installedAt: nowIso,
    updatedAt: nowIso,
    lastSeenAt: nowIso,
  };
}

export function createApp(deps: AppDependencies): Hono {
  const {
    config,
    store,
    fetcher = defaultMetricFetcher,
    fetchImpl = fetch,
    jwks,
    nowMs = () => Date.now(),
  } = deps;

  const app = new Hono();

  let trustedTrmnlOrigin: string | null = null;
  try {
    trustedTrmnlOrigin = new URL(config.trmnlBaseUrl).origin;
  } catch {
    trustedTrmnlOrigin = null;
  }

  app.use(
    "*",
    secureHeaders({
      xFrameOptions: "DENY",
      referrerPolicy: "no-referrer",
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'", NONCE],
        imgSrc: ["'self'", "data:"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        // Include TRMNL origin because Chromium/Safari enforce form-action on 302 redirects after POST /settings
        formAction: trustedTrmnlOrigin ? ["'self'", trustedTrmnlOrigin] : ["'self'"],
        frameAncestors: ["'none'"],
      },
    }),
  );

  // Prevent browser/proxy caching of sensitive auth & settings routes
  app.use("/manage", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });
  app.use("/settings", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });

  // CSRF defense-in-depth on cookie-authenticated browser form routes only
  app.use("/settings", csrf());

  app.get("/", (c) =>
    c.html(
      renderHomePage({
        pluginName: config.pluginName,
        pluginDescription: config.pluginDescription,
        trmnlBaseUrl: config.trmnlBaseUrl,
      }),
    ),
  );

  app.get("/health", (c) => c.json({ ok: true }));

  /**
   * Knowledge Base URL (required by TRMNL's Plugin Creation form).
   */
  app.get("/docs", (c) =>
    c.html(
      renderDocsPage({
        pluginName: config.pluginName,
        pluginDescription: config.pluginDescription,
      }),
    ),
  );

  /**
   * Demo static Support & Troubleshooting page (rendered via hono/jsx).
   */
  app.get("/support", (c) =>
    c.html(
      renderSupportPage({
        pluginName: config.pluginName,
        pluginDescription: config.pluginDescription,
        trmnlBaseUrl: config.trmnlBaseUrl,
      }),
    ),
  );

  /**
   * 1. Installation URL (GET /install?code=...&installation_callback_url=...)
   *
   * Exchanges `code` for an `access_token` BEFORE redirecting the browser back
   * to TRMNL's `installation_callback_url` verbatim.
   */
  app.get("/install", async (c) => {
    const code = c.req.query("code") ?? "";
    const callbackUrl = c.req.query("installation_callback_url") ?? "";

    if (!code || !callbackUrl || !isSafeRedirectUrl(callbackUrl, config.trmnlBaseUrl)) {
      return c.html(
        renderErrorPage({
          pluginName: config.pluginName,
          title: "Invalid Installation Request",
          message: "Missing or invalid TRMNL installation parameters.",
          trmnlBaseUrl: config.trmnlBaseUrl,
        }),
        400,
      );
    }

    let accessToken: string;
    try {
      accessToken = await exchangeInstallCode(code, config.trmnlBaseUrl, fetchImpl);
    } catch (err) {
      const status = err instanceof TokenExchangeError ? err.statusCode : 502;
      const message = err instanceof Error ? err.message : "Failed to exchange TRMNL code";
      return c.html(
        renderErrorPage({
          pluginName: config.pluginName,
          title: "Installation Failed",
          message,
          trmnlBaseUrl: config.trmnlBaseUrl,
        }),
        status as 400 | 502,
      );
    }

    const nowIso = new Date(nowMs()).toISOString();
    const existing = await store.getByToken(accessToken);
    if (!existing) {
      await store.saveByToken({
        accessToken,
        userUuid: null,
        pluginSettingId: null,
        trmnlUserId: null,
        fullName: null,
        firstName: null,
        lastName: null,
        emailReceived: false,
        locale: "en",
        timeZoneLabel: null,
        timeZoneIana: "UTC",
        utcOffset: 0,
        preferences: { ...DEFAULT_PREFERENCES },
        installedAt: nowIso,
        updatedAt: nowIso,
        lastSeenAt: nowIso,
      });
    }

    // Treat installation_callback_url as opaque and redirect verbatim
    return c.redirect(callbackUrl, 302);
  });

  /**
   * 2. Installation Success Webhook (POST /webhook/installed)
   *
   * Sent once by TRMNL (no retries) after the user clicks Save on the new instance.
   */
  app.post("/webhook/installed", async (c) => {
    const token = extractBearerToken(c.req.header("Authorization"));
    if (!token) {
      return c.json({ error: "Missing Authorization Bearer token" }, 401);
    }

    let body: Partial<TrmnlInstallWebhookBody>;
    try {
      body = await c.req.json<Partial<TrmnlInstallWebhookBody>>();
    } catch {
      return c.json({ error: "Invalid JSON body" }, 400);
    }

    const user = body.user;
    if (!user || typeof user.uuid !== "string" || !user.uuid) {
      return c.json({ error: "Missing user.uuid in webhook payload" }, 400);
    }

    const nowIso = new Date(nowMs()).toISOString();
    const existing = await store.getByToken(token);
    if (!existing) {
      return c.json({ error: "Unknown installation token" }, 401);
    }
    if (existing.userUuid && existing.userUuid !== user.uuid) {
      return c.json({ error: "Token is already bound to a different installation" }, 409);
    }

    const record: PluginInstallation = {
      accessToken: token,
      userUuid: user.uuid,
      pluginSettingId:
        typeof user.plugin_setting_id === "number" ? user.plugin_setting_id : null,
      trmnlUserId: typeof user.id === "number" ? user.id : null,
      fullName: typeof user.name === "string" ? user.name.trim() || null : null,
      // Data minimization: email is intentionally not stored (only tracked as a boolean)
      firstName: typeof user.first_name === "string" ? user.first_name.trim() || null : null,
      lastName: typeof user.last_name === "string" ? user.last_name.trim() || null : null,
      emailReceived: typeof user.email === "string" && user.email.trim().length > 0,
      locale: typeof user.locale === "string" && user.locale ? user.locale : "en",
      timeZoneLabel: typeof user.time_zone === "string" ? user.time_zone.trim() || null : null,
      timeZoneIana:
        typeof user.time_zone_iana === "string" && user.time_zone_iana
          ? user.time_zone_iana
          : "UTC",
      utcOffset: typeof user.utc_offset === "number" ? user.utc_offset : 0,
      preferences: existing?.preferences ?? { ...DEFAULT_PREFERENCES },
      installedAt: existing?.installedAt ?? nowIso,
      updatedAt: nowIso,
      lastSeenAt: nowIso,
    };

    await store.saveByToken(record);
    return c.json({ ok: true });
  });

  /**
   * 3. Plugin Management URL (GET /manage?uuid=...&jwt=...)
   *
   * Register this URL WITHOUT any query string of its own.
   * Verifies the RS256 JWT (`sub === uuid`, `aud === TRMNL_CLIENT_ID`, `exp`),
   * starts a signed HttpOnly session cookie, and redirects to a clean `/settings` URL.
   */
  app.get("/manage", async (c) => {
    const uuid = c.req.query("uuid") ?? "";
    const jwt = c.req.query("jwt") ?? "";

    try {
      await verifyManagementJwt({
        token: jwt,
        expectedUuid: uuid,
        clientId: config.clientId,
        trmnlBaseUrl: config.trmnlBaseUrl,
        jwks,
      });
    } catch (err) {
      const message =
        err instanceof JwtVerificationError ? err.message : "Invalid TRMNL management token";
      return c.html(
        renderErrorPage({
          pluginName: config.pluginName,
          title: "Authentication Failed",
          message,
          trmnlBaseUrl: config.trmnlBaseUrl,
        }),
        403,
      );
    }

    const installation = await store.getByUuid(uuid);
    if (!installation) {
      return c.html(
        renderErrorPage({
          pluginName: config.pluginName,
          title: "Installation Not Found",
          message:
            "We could not find an active installation for this TRMNL instance. Try reinstalling the plugin.",
          trmnlBaseUrl: config.trmnlBaseUrl,
        }),
        404,
      );
    }

    if (!config.sessionSecret) {
      return c.html(
        renderErrorPage({
          pluginName: config.pluginName,
          title: "Server Misconfigured",
          message: "Missing SESSION_SECRET configuration on the plugin server.",
          trmnlBaseUrl: config.trmnlBaseUrl,
        }),
        500,
      );
    }

    const sessionToken = await createSessionToken(
      uuid,
      config.sessionSecret,
      Math.floor(nowMs() / 1000),
    );
    const isHttps = new URL(c.req.url).protocol === "https:";
    setCookie(c, SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      secure: isHttps,
      sameSite: "Lax",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });

    return c.redirect("/settings", 302);
  });

  /**
   * Internal Settings UI (GET /settings, POST /settings)
   */
  app.get("/settings", async (c) => {
    const cookie = getCookie(c, SESSION_COOKIE_NAME);
    const session = await verifySessionToken(
      cookie,
      config.sessionSecret,
      Math.floor(nowMs() / 1000),
    );
    if (!session) {
      return c.html(
        renderErrorPage({
          pluginName: config.pluginName,
          title: "Session Expired",
          message: "Your settings session has expired or is missing.",
          trmnlBaseUrl: config.trmnlBaseUrl,
        }),
        401,
      );
    }

    const installation = await store.getByUuid(session.uuid);
    if (!installation) {
      deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });
      return c.html(
        renderErrorPage({
          pluginName: config.pluginName,
          title: "Installation Not Found",
          message: "This plugin instance is no longer installed.",
          trmnlBaseUrl: config.trmnlBaseUrl,
        }),
        404,
      );
    }

    let debug;
    if (config.showDebugInspector) {
      const now = nowMs();
      const lookupKey = installation.userUuid ?? installation.accessToken;
      const [cachedData, lastMarkup] = await Promise.all([
        store.getCachedData(lookupKey),
        store.getLastMarkup(lookupKey),
      ]);
      const previewSnapshot = cachedData?.snapshot ?? (await fetcher(installation));
      const previewMarkup = buildMarkupResponse({
        pluginName: config.pluginName,
        installation,
        snapshot: previewSnapshot,
        metadata: lastMarkup?.trmnl,
        nowMs: now,
      });
      debug = {
        origin: new URL(c.req.url).origin,
        cachedData,
        lastMarkup,
        mergeVariablesPreview: previewMarkup.merge_variables,
      };
    }

    return c.html(
      renderSettingsPage({
        pluginName: config.pluginName,
        trmnlBaseUrl: config.trmnlBaseUrl,
        installation,
        debug,
        nonce: c.get("secureHeadersNonce"),
      }),
    );
  });

  app.post("/settings", async (c) => {
    const cookie = getCookie(c, SESSION_COOKIE_NAME);
    const session = await verifySessionToken(
      cookie,
      config.sessionSecret,
      Math.floor(nowMs() / 1000),
    );
    if (!session) {
      return c.html(
        renderErrorPage({
          pluginName: config.pluginName,
          title: "Session Expired",
          message: "Your settings session expired before saving.",
          trmnlBaseUrl: config.trmnlBaseUrl,
        }),
        401,
      );
    }

    const installation = await store.getByUuid(session.uuid);
    if (!installation) {
      deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });
      return c.html(
        renderErrorPage({
          pluginName: config.pluginName,
          title: "Installation Not Found",
          message: "This plugin instance is no longer installed.",
          trmnlBaseUrl: config.trmnlBaseUrl,
        }),
        404,
      );
    }

    const form = await c.req.parseBody();
    const rawTitle = typeof form.custom_title === "string" ? form.custom_title.trim().slice(0, 40) : "";
    const rawNote = typeof form.status_note === "string" ? form.status_note.trim().slice(0, 160) : "";
    const rawUnit = typeof form.metric_unit === "string" ? form.metric_unit : "";
    const rawTtl = Number(typeof form.cache_ttl_minutes === "string" ? form.cache_ttl_minutes : 5);

    const updatedPrefs: UserPreferences = {
      customTitle: rawTitle,
      statusNote: rawNote,
      metricUnit: ALLOWED_UNITS.has(rawUnit) ? rawUnit : "",
      cacheTtlMinutes: ALLOWED_TTL_MINUTES.has(rawTtl) ? rawTtl : 5,
      showDetails: form.show_details === "true",
      showGreeting: form.show_greeting === "true",
    };

    const nowIso = new Date(nowMs()).toISOString();
    const updated: PluginInstallation = {
      ...installation,
      preferences: updatedPrefs,
      updatedAt: nowIso,
      lastSeenAt: nowIso,
    };

    await store.saveByToken(updated);
    await store.deleteCachedData(updated.userUuid ?? updated.accessToken);

    const shouldReturn = form.return_to_trmnl === "true";
    if (shouldReturn && updated.pluginSettingId) {
      deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });
      const returnUrl = `${config.trmnlBaseUrl.replace(/\/+$/, "")}/plugin_settings/${updated.pluginSettingId}/edit?force_refresh=true`;
      return c.redirect(returnUrl, 302);
    }

    let debug;
    if (config.showDebugInspector) {
      const lookupKey = updated.userUuid ?? updated.accessToken;
      const [previewSnapshot, lastMarkup] = await Promise.all([
        fetcher(updated),
        store.getLastMarkup(lookupKey),
      ]);
      const previewMarkup = buildMarkupResponse({
        pluginName: config.pluginName,
        installation: updated,
        snapshot: previewSnapshot,
        metadata: lastMarkup?.trmnl,
        nowMs: nowMs(),
      });
      debug = {
        origin: new URL(c.req.url).origin,
        cachedData: null,
        lastMarkup,
        mergeVariablesPreview: previewMarkup.merge_variables,
      };
    }

    return c.html(
      renderSettingsPage({
        pluginName: config.pluginName,
        trmnlBaseUrl: config.trmnlBaseUrl,
        installation: updated,
        saved: true,
        debug,
        nonce: c.get("secureHeadersNonce"),
      }),
    );
  });

  /**
   * 4. Plugin Markup URL (POST /markup)
   *
   * TRMNL sends a form-encoded POST with `Authorization: Bearer <access_token>`,
   * `user_uuid`, and nested `trmnl[...]` metadata. Must respond within 10s with
   * JSON containing all 4 layout keys + `merge_variables`.
   */
  app.post("/markup", async (c) => {
    const token = extractBearerToken(c.req.header("Authorization"));
    const now = nowMs();
    const nowIso = new Date(now).toISOString();

    let installation: PluginInstallation | null = token ? await store.getByToken(token) : null;

    if (!installation && config.allowDevPreview) {
      const devToken = config.devAccessToken || token || "dev-local-token";
      installation = (await store.getByToken(devToken)) ?? buildDevInstallation(devToken, nowIso);
    }

    if (!installation) {
      return c.json({ error: token ? "Unknown installation token" : "Missing Bearer token" }, token ? 404 : 401);
    }

    const rawBody = await c.req.text();
    const parsed = parseMarkupRequest(rawBody);

    const lookupKey = installation.userUuid ?? installation.accessToken;
    const metricsPromise = loadMetricsWithCache({
      installation,
      store,
      fetcher,
      nowMs: now,
    });

    const [{ snapshot }] = await Promise.all([
      metricsPromise,
      config.showDebugInspector
        ? store.setLastMarkup(lookupKey, {
            receivedAt: nowIso,
            method: c.req.method,
            path: new URL(c.req.url).pathname,
            headers: captureSafeHeaders(c.req.raw),
            rawFormParams: captureRawFormParams(rawBody),
            userUuid: parsed.user_uuid,
            trmnl: parsed.trmnl ?? {},
          })
        : Promise.resolve(),
    ]);

    const response = buildMarkupResponse({
      pluginName: config.pluginName,
      installation,
      snapshot,
      metadata: parsed.trmnl,
      nowMs: now,
    });

    return c.json(response);
  });

  /**
   * 5. Uninstallation Webhook (POST /webhook/uninstalled)
   *
   * Sent once by TRMNL (10s timeout, no retries) when a user deletes the instance.
   * Performs idempotent teardown of all user data & cache entries.
   */
  app.post("/webhook/uninstalled", async (c) => {
    const token = extractBearerToken(c.req.header("Authorization"));
    if (!token) {
      return c.json({ error: "Missing Authorization Bearer token" }, 401);
    }

    let body: Partial<TrmnlUninstallWebhookBody> = {};
    try {
      body = await c.req.json<Partial<TrmnlUninstallWebhookBody>>();
    } catch {
      // Proceed with token-based deletion even if body is malformed
    }

    await store.deleteByToken(token);
    if (typeof body.user_uuid === "string" && body.user_uuid) {
      await store.deleteByUuid(body.user_uuid);
    }

    return c.json({ ok: true });
  });

  app.notFound((c) => {
    const pathname = new URL(c.req.url).pathname;
    if (isApiPath(pathname)) {
      return c.json({ error: "Not Found" }, 404);
    }
    return c.html(
      renderErrorPage({
        pluginName: config.pluginName,
        title: "Page Not Found",
        message: "The page you requested does not exist on this plugin server.",
        trmnlBaseUrl: config.trmnlBaseUrl,
      }),
      404,
    );
  });

  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      return err.getResponse();
    }
    const pathname = new URL(c.req.url).pathname;
    console.error(
      JSON.stringify({
        level: "error",
        method: c.req.method,
        path: pathname,
        error: err.name || "Error",
        message: err.message || "Unexpected server error",
      }),
    );
    if (isApiPath(pathname)) {
      return c.json({ error: "Internal server error" }, 500);
    }
    return c.html(
      renderErrorPage({
        pluginName: config.pluginName,
        title: "Something Went Wrong",
        message: "An unexpected server error occurred. Please try again in a moment.",
        trmnlBaseUrl: config.trmnlBaseUrl,
      }),
      500,
    );
  });

  return app;
}
