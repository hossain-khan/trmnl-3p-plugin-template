import { describe, expect, it, vi } from "vitest";
import { generateKeyPair, SignJWT } from "jose";
import { createApp } from "../../src/core/app.js";
import { MemoryPluginStore } from "../../src/core/store.js";
import type { AppConfig, MetricSnapshot } from "../../src/core/trmnl/types.js";

const TEST_CONFIG: AppConfig = {
  pluginName: "Devel TRMNL 3P",
  pluginDescription: "Third-party TRMNL metrics plugin",
  trmnlBaseUrl: "https://trmnl.com",
  clientId: "client_test_123",
  sessionSecret: "super-secret-session-key-at-least-32-chars",
  allowDevPreview: false,
  showDebugInspector: true,
};

async function createTestKeys() {
  return generateKeyPair("RS256");
}

async function signManagementJwt(
  privateKey: CryptoKey,
  claims: { sub: string; aud: string; expiresIn?: string },
) {
  return new SignJWT({})
    .setProtectedHeader({ alg: "RS256", kid: "test-key-1" })
    .setSubject(claims.sub)
    .setAudience(claims.aud)
    .setIssuedAt()
    .setExpirationTime(claims.expiresIn ?? "2m")
    .sign(privateKey);
}

describe("TRMNL Third Party plugin full lifecycle", () => {
  it("completes install -> installed webhook -> manage -> settings -> markup -> uninstall", async () => {
    const { publicKey, privateKey } = await createTestKeys();
    const store = new MemoryPluginStore();
    const fetcher = vi.fn(async (inst): Promise<MetricSnapshot> => ({
      has_data: true,
      title: "Example Value",
      value: inst.preferences.metricUnit ? `42${inst.preferences.metricUnit}` : 42,
      status: "success",
      status_label: "Online",
      status_description: inst.preferences.statusNote || "Default status",
      detail_1: "100",
      detail_2: "50",
      detail_3: "75",
    }));

    const mockFetch = vi.fn(async () =>
      new Response(JSON.stringify({ access_token: "tok_permanent_1" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ) as unknown as typeof fetch;

    const app = createApp({
      config: TEST_CONFIG,
      store,
      fetcher,
      fetchImpl: mockFetch,
      jwks: publicKey,
      nowMs: () => Date.UTC(2026, 11, 20, 14, 30, 0),
    });

    // 1. GET /install: exchanges code BEFORE redirecting to callback verbatim
    const callbackUrl =
      "https://trmnl.com/plugin_settings/new?keyname=devel_3p&code=code_123&playlist_item_id=99";
    const installRes = await app.request(
      `/install?code=code_123&installation_callback_url=${encodeURIComponent(callbackUrl)}`,
    );
    expect(installRes.status).toBe(302);
    expect(installRes.headers.get("location")).toBe(callbackUrl);
    expect(await store.getByToken("tok_permanent_1")).not.toBeNull();

    // 2. POST /webhook/installed: stores user uuid, setting id, first_name (omits email)
    const uuid = "674c9d99-cea1-4e52-9025-9efbe0e30901";
    const webhookRes = await app.request("/webhook/installed", {
      method: "POST",
      headers: {
        Authorization: "Bearer tok_permanent_1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        user: {
          id: 5678,
          name: "Ronak J",
          email: "ronak@trmnl.com",
          first_name: "Ronak",
          last_name: "J",
          locale: "en",
          time_zone_iana: "America/Los_Angeles",
          utc_offset: -28800,
          plugin_setting_id: 1234,
          uuid,
        },
      }),
    });
    expect(webhookRes.status).toBe(200);
    const saved = await store.getByUuid(uuid);
    expect(saved?.firstName).toBe("Ronak");
    expect(saved?.fullName).toBe("Ronak J");
    expect(saved?.lastName).toBe("J");
    expect(saved?.trmnlUserId).toBe(5678);
    expect(saved?.emailReceived).toBe(true);
    expect(saved?.pluginSettingId).toBe(1234);
    expect(JSON.stringify(saved)).not.toContain("ronak@trmnl.com");

    // 3. GET /manage: rejects bad audience, accepts valid JWT and redirects to /settings
    const badAudJwt = await signManagementJwt(privateKey, { sub: uuid, aud: "wrong_client" });
    const badManageRes = await app.request(`/manage?uuid=${uuid}&jwt=${badAudJwt}`);
    expect(badManageRes.status).toBe(403);

    const goodJwt = await signManagementJwt(privateKey, {
      sub: uuid,
      aud: TEST_CONFIG.clientId,
    });
    const manageRes = await app.request(`/manage?uuid=${uuid}&jwt=${goodJwt}`);
    expect(manageRes.status).toBe(302);
    expect(manageRes.headers.get("location")).toBe("/settings");
    const setCookieHeader = manageRes.headers.get("set-cookie");
    expect(setCookieHeader).toContain("trmnl_3p_session=");
    const cookiePair = setCookieHeader!.split(";")[0]!;

    // 4. GET /settings & POST /settings: save user preferences and force refresh back to TRMNL
    const settingsGetRes = await app.request("/settings", {
      headers: { Cookie: cookiePair },
    });
    expect(settingsGetRes.status).toBe(200);
    const settingsHtml = await settingsGetRes.text();
    expect(settingsHtml).toContain("Ronak");
    expect(settingsHtml).toContain('id="debug-toggle" aria-expanded="false"');
    expect(settingsHtml).toContain("TRMNL 3P Flow");
    // Ensure raw access_token is masked and never leaked in the debug inspector
    expect(settingsHtml).not.toContain("tok_permanent_1");
    expect(settingsHtml).toContain("tok_••••nt_1");

    const settingsPostRes = await app.request("/settings", {
      method: "POST",
      headers: {
        Cookie: cookiePair,
        Origin: "http://localhost",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        custom_title: "Edge Status",
        status_note: "Focusing on Q4 launch",
        metric_unit: "%",
        cache_ttl_minutes: "15",
        show_details: "true",
        show_greeting: "true",
        return_to_trmnl: "true",
      }).toString(),
    });
    expect(settingsPostRes.status).toBe(302);
    expect(settingsPostRes.headers.get("location")).toBe(
      "https://trmnl.com/plugin_settings/1234/edit?force_refresh=true",
    );

    // 5. POST /markup: returns all 4 layouts + personalized merge_variables + caches upstream fetch
    fetcher.mockClear();
    const markupBody = new URLSearchParams({
      user_uuid: uuid,
      "trmnl[user][first_name]": "Ronak",
      "trmnl[user][utc_offset]": "-28800",
      "trmnl[device][width]": "800",
      "trmnl[device][height]": "480",
      "trmnl[device][orientation]": "landscape",
      "trmnl[device][bit_depth]": "1",
      "trmnl[plugin_settings][instance_name]": "My Instance",
    }).toString();

    const markupRes1 = await app.request("/markup", {
      method: "POST",
      headers: {
        Authorization: "Bearer tok_permanent_1",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: markupBody,
    });
    expect(markupRes1.status).toBe(200);
    const markupJson = (await markupRes1.json()) as {
      markup: string;
      markup_half_horizontal: string;
      markup_half_vertical: string;
      markup_quadrant: string;
      merge_variables: Record<string, unknown>;
    };
    expect(markupJson.markup).toContain('<div class="layout');
    expect(markupJson.markup_half_horizontal).toContain('<div class="layout');
    expect(markupJson.markup_half_vertical).toContain('<div class="layout');
    expect(markupJson.markup_quadrant).toContain('<div class="layout');
    expect(markupJson.merge_variables.resolved_title).toBe("Hi Ronak — Edge Status");
    expect(markupJson.merge_variables.value).toBe("42%");
    expect(markupJson.merge_variables.status_description).toBe("Focusing on Q4 launch");
    expect(markupJson.merge_variables.is_frame).toBe(false);
    expect(markupJson.merge_variables.device_width).toBe(800);
    expect(markupJson.merge_variables.device_height).toBe(480);
    expect(markupJson.merge_variables.device_orientation).toBe("landscape");
    expect(markupJson.merge_variables.device_bit_depth).toBe(1);
    expect(markupJson.merge_variables.dev_device_info).toBe("800x480 · landscape · 1-bit");
    expect(fetcher).toHaveBeenCalledTimes(1);

    // Second markup call hits server-side cache (still 1 fetcher call)
    const markupRes2 = await app.request("/markup", {
      method: "POST",
      headers: {
        Authorization: "Bearer tok_permanent_1",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: markupBody,
    });
    expect(markupRes2.status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(1);

    const lastMarkup = await store.getLastMarkup(uuid);
    expect(lastMarkup?.method).toBe("POST");
    expect(lastMarkup?.path).toBe("/markup");
    expect(lastMarkup?.headers.authorization).toBe("Bearer tok_••••nt_1");
    expect(lastMarkup?.rawFormParams["trmnl[device][width]"]).toBe("800");
    expect(lastMarkup?.trmnl.device?.width).toBe("800");
    expect(lastMarkup?.trmnl.plugin_settings?.instance_name).toBe("My Instance");

    // 6. POST /webhook/uninstalled: deletes all user data idempotently
    const uninstallRes = await app.request("/webhook/uninstalled", {
      method: "POST",
      headers: {
        Authorization: "Bearer tok_permanent_1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ user_uuid: uuid }),
    });
    expect(uninstallRes.status).toBe(200);
    expect(await store.getByToken("tok_permanent_1")).toBeNull();
    expect(await store.getByUuid(uuid)).toBeNull();

    // Subsequent markup request is now rejected
    const afterUninstallRes = await app.request("/markup", {
      method: "POST",
      headers: {
        Authorization: "Bearer tok_permanent_1",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: markupBody,
    });
    expect(afterUninstallRes.status).toBe(404);
  });

  it("rejects /manage when JWT sub does not match uuid query param", async () => {
    const { publicKey, privateKey } = await createTestKeys();
    const app = createApp({
      config: TEST_CONFIG,
      store: new MemoryPluginStore(),
      jwks: publicKey,
    });

    const jwt = await signManagementJwt(privateKey, {
      sub: "uuid-a",
      aud: TEST_CONFIG.clientId,
    });
    const res = await app.request(`/manage?uuid=uuid-b&jwt=${jwt}`);
    expect(res.status).toBe(403);
  });

  it("serves / landing page, /docs Knowledge Base, /support demo page, and /health", async () => {
    const app = createApp({
      config: TEST_CONFIG,
      store: new MemoryPluginStore(),
    });
    expect((await app.request("/health")).status).toBe(200);

    const homeRes = await app.request("/");
    expect(homeRes.status).toBe(200);
    expect(homeRes.headers.get("content-type")).toContain("text/html");
    const homeHtml = await homeRes.text();
    expect(homeHtml).toContain("<!doctype html>");
    expect(homeHtml).toContain(TEST_CONFIG.pluginName);
    expect(homeHtml).toContain("About This TRMNL Plugin");
    expect(homeHtml).toContain('href="/docs"');
    expect(homeHtml).toContain('href="/support"');

    const docsRes = await app.request("/docs");
    expect(docsRes.status).toBe(200);
    const docsHtml = await docsRes.text();
    expect(docsHtml).toContain("<!doctype html>");
    expect(docsHtml).toContain("Setup Guide");

    const supportRes = await app.request("/support");
    expect(supportRes.status).toBe(200);
    const supportHtml = await supportRes.text();
    expect(supportHtml).toContain("<!doctype html>");
    expect(supportHtml).toContain("Support");
    expect(supportHtml).toContain("support@example.invalid");
  });

  it("auto-escapes untrusted strings in hono/jsx pages", async () => {
    const app = createApp({
      config: {
        ...TEST_CONFIG,
        pluginName: '<script>alert("xss")</script>',
      },
      store: new MemoryPluginStore(),
    });
    const res = await app.request("/support");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).not.toContain('<script>alert("xss")</script>');
    expect(html).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
  });

  it("rejects open redirect callback URLs on GET /install", async () => {
    const store = new MemoryPluginStore();
    const mockFetch = vi.fn() as unknown as typeof fetch;
    const app = createApp({
      config: TEST_CONFIG,
      store,
      fetchImpl: mockFetch,
    });

    const evilCallback = "https://evil.example.com/phish?code=code_123";
    const res = await app.request(
      `/install?code=code_123&installation_callback_url=${encodeURIComponent(evilCallback)}`,
    );
    expect(res.status).toBe(400);
    // Token exchange must not even be attempted for an untrusted callback origin
    expect(mockFetch).not.toHaveBeenCalled();

    // Scheme downgrade to http:// on trmnl.com must also be rejected
    const downgradeRes = await app.request(
      `/install?code=code_123&installation_callback_url=${encodeURIComponent("http://trmnl.com/plugin_settings/new")}`,
    );
    expect(downgradeRes.status).toBe(400);
  });

  it("rejects unknown tokens and UUID rebinding on POST /webhook/installed", async () => {
    const store = new MemoryPluginStore();
    const app = createApp({
      config: TEST_CONFIG,
      store,
    });

    // Unknown Bearer token is rejected (prevents KV spam & UUID hijacking)
    const unknownRes = await app.request("/webhook/installed", {
      method: "POST",
      headers: {
        Authorization: "Bearer tok_never_issued",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        user: { uuid: "victim-uuid-1", plugin_setting_id: 1 },
      }),
    });
    expect(unknownRes.status).toBe(401);
    expect(await store.getByUuid("victim-uuid-1")).toBeNull();

    // Seed an installed token bound to uuid-1
    await store.saveByToken({
      accessToken: "tok_existing_1",
      userUuid: "uuid-1",
      pluginSettingId: 10,
      trmnlUserId: 1,
      fullName: "User One",
      firstName: "User",
      lastName: "One",
      emailReceived: false,
      locale: "en",
      timeZoneLabel: "UTC",
      timeZoneIana: "UTC",
      utcOffset: 0,
      preferences: {
        customTitle: "",
        statusNote: "",
        metricUnit: "",
        cacheTtlMinutes: 5,
        showDetails: true,
        showGreeting: false,
      },
      installedAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      lastSeenAt: "2026-01-01T00:00:00.000Z",
    });

    // Attempting to rebind the same token to a different uuid fails with 409
    const rebindRes = await app.request("/webhook/installed", {
      method: "POST",
      headers: {
        Authorization: "Bearer tok_existing_1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        user: { uuid: "uuid-2", plugin_setting_id: 20 },
      }),
    });
    expect(rebindRes.status).toBe(409);

    // Idempotent re-delivery for the same uuid succeeds
    const idempotentRes = await app.request("/webhook/installed", {
      method: "POST",
      headers: {
        Authorization: "Bearer tok_existing_1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        user: { uuid: "uuid-1", plugin_setting_id: 10, first_name: "Updated" },
      }),
    });
    expect(idempotentRes.status).toBe(200);
    expect((await store.getByUuid("uuid-1"))?.firstName).toBe("Updated");
  });

  it("enforces security headers, no-store caching, CSP nonce, and CSRF on /settings", async () => {
    const { publicKey, privateKey } = await createTestKeys();
    const store = new MemoryPluginStore();
    const uuid = "csrf-test-uuid";
    await store.saveByToken({
      accessToken: "tok_csrf_1",
      userUuid: uuid,
      pluginSettingId: 42,
      trmnlUserId: 1,
      fullName: "Test User",
      firstName: "Test",
      lastName: "User",
      emailReceived: false,
      locale: "en",
      timeZoneLabel: "UTC",
      timeZoneIana: "UTC",
      utcOffset: 0,
      preferences: {
        customTitle: "",
        statusNote: "",
        metricUnit: "",
        cacheTtlMinutes: 5,
        showDetails: true,
        showGreeting: false,
      },
      installedAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      lastSeenAt: "2026-01-01T00:00:00.000Z",
    });

    const app = createApp({
      config: TEST_CONFIG,
      store,
      jwks: publicKey,
    });

    const jwt = await signManagementJwt(privateKey, {
      sub: uuid,
      aud: TEST_CONFIG.clientId,
    });
    const manageRes = await app.request(`/manage?uuid=${uuid}&jwt=${jwt}`);
    expect(manageRes.status).toBe(302);
    expect(manageRes.headers.get("cache-control")).toBe("no-store");
    expect(manageRes.headers.get("referrer-policy")).toBe("no-referrer");
    expect(manageRes.headers.get("x-frame-options")).toBe("DENY");
    expect(manageRes.headers.get("x-content-type-options")).toBe("nosniff");

    const cookiePair = manageRes.headers.get("set-cookie")!.split(";")[0]!;
    const settingsGetRes = await app.request("/settings", {
      headers: { Cookie: cookiePair },
    });
    expect(settingsGetRes.status).toBe(200);
    expect(settingsGetRes.headers.get("cache-control")).toBe("no-store");
    const csp = settingsGetRes.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("form-action 'self' https://trmnl.com");
    const nonceMatch = /'nonce-([^']+)'/.exec(csp);
    expect(nonceMatch?.[1]).toBeTruthy();
    const settingsHtml = await settingsGetRes.text();
    expect(settingsHtml).toContain(`<script nonce="${nonceMatch![1]}">`);

    // Cross-site POST to /settings is blocked by CSRF middleware
    const crossOriginPost = await app.request("/settings", {
      method: "POST",
      headers: {
        Cookie: cookiePair,
        Origin: "https://evil.example.com",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ custom_title: "Hacked" }).toString(),
    });
    expect(crossOriginPost.status).toBe(403);

    // Missing Origin and Sec-Fetch-Site is also blocked
    const noOriginPost = await app.request("/settings", {
      method: "POST",
      headers: {
        Cookie: cookiePair,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ custom_title: "Hacked" }).toString(),
    });
    expect(noOriginPost.status).toBe(403);

    // Same-origin Sec-Fetch-Site is allowed
    const sameOriginPost = await app.request("/settings", {
      method: "POST",
      headers: {
        Cookie: cookiePair,
        "Sec-Fetch-Site": "same-origin",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ custom_title: "Safe Title", return_to_trmnl: "false" }).toString(),
    });
    expect(sameOriginPost.status).toBe(200);
    expect((await store.getByUuid(uuid))?.preferences.customTitle).toBe("Safe Title");
  });

  it("skips debug KV writes on /markup when showDebugInspector is false and degrades gracefully on fetcher errors", async () => {
    const store = new MemoryPluginStore();
    const setLastMarkupSpy = vi.spyOn(store, "setLastMarkup");
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const uuid = "resilience-uuid";

    await store.saveByToken({
      accessToken: "tok_resilient_1",
      userUuid: uuid,
      pluginSettingId: 99,
      trmnlUserId: 1,
      fullName: "Resilient User",
      firstName: "Resilient",
      lastName: "User",
      emailReceived: false,
      locale: "en",
      timeZoneLabel: "UTC",
      timeZoneIana: "UTC",
      utcOffset: 0,
      preferences: {
        customTitle: "",
        statusNote: "",
        metricUnit: "",
        cacheTtlMinutes: 5,
        showDetails: true,
        showGreeting: false,
      },
      installedAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      lastSeenAt: "2026-01-01T00:00:00.000Z",
    });

    const failingFetcher = vi.fn(async () => {
      throw new Error("Upstream API down");
    });

    const app = createApp({
      config: { ...TEST_CONFIG, showDebugInspector: false },
      store,
      fetcher: failingFetcher,
    });

    const res = await app.request("/markup", {
      method: "POST",
      headers: {
        Authorization: "Bearer tok_resilient_1",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ user_uuid: uuid }).toString(),
    });

    expect(res.status).toBe(200);
    expect(setLastMarkupSpy).not.toHaveBeenCalled();
    expect(await store.getLastMarkup(uuid)).toBeNull();
    const body = (await res.json()) as { merge_variables: { has_data: boolean; status_label: string } };
    expect(body.merge_variables.has_data).toBe(false);
    expect(body.merge_variables.status_label).toBe("Offline");

    errSpy.mockRestore();
  });

  it("handles 404 and unexpected 500 errors cleanly for browser and API routes", async () => {
    const store = new MemoryPluginStore();
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(store, "getByToken").mockRejectedValueOnce(new Error("KV outage"));

    const app = createApp({
      config: TEST_CONFIG,
      store,
    });

    const html404 = await app.request("/nonexistent-page");
    expect(html404.status).toBe(404);
    expect(html404.headers.get("content-type")).toContain("text/html");
    expect(await html404.text()).toContain("Page Not Found");

    const api404 = await app.request("/webhook/unknown", { method: "POST" });
    expect(api404.status).toBe(404);
    expect(await api404.json()).toEqual({ error: "Not Found" });

    const api500 = await app.request("/markup", {
      method: "POST",
      headers: { Authorization: "Bearer tok_any" },
    });
    expect(api500.status).toBe(500);
    expect(await api500.json()).toEqual({ error: "Internal server error" });
    expect(errSpy).toHaveBeenCalledTimes(1);

    errSpy.mockRestore();
  });
});
