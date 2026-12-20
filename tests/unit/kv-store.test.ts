import { describe, expect, it } from "vitest";
import { CloudflareKvStore } from "../../src/adapters/cloudflare/kv-store.js";
import { DEFAULT_PREFERENCES, type PluginInstallation } from "../../src/core/trmnl/types.js";

function createMockKv(): KVNamespace {
  const map = new Map<string, string>();
  return {
    get: async (key: string, type?: string) => {
      const val = map.get(key);
      if (val === undefined) return null;
      return type === "json" ? JSON.parse(val) : val;
    },
    put: async (key: string, value: string) => {
      map.set(key, value);
    },
    delete: async (key: string) => {
      map.delete(key);
    },
  } as unknown as KVNamespace;
}

describe("CloudflareKvStore", () => {
  it("saves, looks up by token and uuid, caches data, and deletes cleanly", async () => {
    const store = new CloudflareKvStore(createMockKv());
    const inst: PluginInstallation = {
      accessToken: "tok_cf_1",
      userUuid: "uuid-cf-1",
      pluginSettingId: 42,
      trmnlUserId: 99,
      fullName: "Alice Smith",
      firstName: "Alice",
      lastName: "Smith",
      emailReceived: true,
      locale: "en",
      timeZoneLabel: "UTC",
      timeZoneIana: "UTC",
      utcOffset: 0,
      preferences: { ...DEFAULT_PREFERENCES, customTitle: "CF Title" },
      installedAt: "2026-12-20T00:00:00Z",
      updatedAt: "2026-12-20T00:00:00Z",
      lastSeenAt: "2026-12-20T00:00:00Z",
    };

    await store.saveByToken(inst);
    expect((await store.getByToken("tok_cf_1"))?.preferences.customTitle).toBe("CF Title");
    expect((await store.getByUuid("uuid-cf-1"))?.accessToken).toBe("tok_cf_1");

    await store.setCachedData(
      "uuid-cf-1",
      {
        fetchedAt: 1000,
        snapshot: {
          has_data: true,
          title: "T",
          value: 1,
          status: "success",
          status_label: "OK",
          status_description: "OK",
          detail_1: "1",
          detail_2: "2",
          detail_3: "3",
        },
      },
      300,
    );
    expect((await store.getCachedData("uuid-cf-1"))?.snapshot.value).toBe(1);

    await store.deleteByUuid("uuid-cf-1");
    expect(await store.getByToken("tok_cf_1")).toBeNull();
    expect(await store.getByUuid("uuid-cf-1")).toBeNull();
    expect(await store.getCachedData("uuid-cf-1")).toBeNull();
  });
});
