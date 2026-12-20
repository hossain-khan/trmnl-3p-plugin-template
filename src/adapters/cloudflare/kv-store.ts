import type { PluginStore } from "../../core/store.js";
import type {
  CachedMetricSnapshot,
  LastMarkupCapture,
  PluginInstallation,
} from "../../core/trmnl/types.js";

const TOKEN_PREFIX = "install:token:";
const UUID_PREFIX = "install:uuid:";
const CACHE_PREFIX = "cache:data:";
const LAST_MARKUP_PREFIX = "debug:last_markup:";
const LAST_MARKUP_TTL_SECONDS = 24 * 60 * 60; // 24 hours

/**
 * Cloudflare Workers KV implementation of `PluginStore`.
 *
 * Keys:
 * - `install:token:<accessToken>` -> JSON(PluginInstallation)
 * - `install:uuid:<userUuid>`     -> `<accessToken>` (secondary lookup index)
 * - `cache:data:<userUuid>`       -> JSON(CachedMetricSnapshot) with KV expirationTtl
 */
export class CloudflareKvStore implements PluginStore {
  constructor(private readonly kv: KVNamespace) {}

  async saveByToken(installation: PluginInstallation): Promise<void> {
    const serialized = JSON.stringify(installation);
    const ops: Promise<void>[] = [
      this.kv.put(`${TOKEN_PREFIX}${installation.accessToken}`, serialized),
    ];
    if (installation.userUuid) {
      // Store full record under uuid as well to avoid KV stale reads right after install
      ops.push(this.kv.put(`${UUID_PREFIX}${installation.userUuid}`, serialized));
    }
    await Promise.all(ops);
  }

  async getByToken(accessToken: string): Promise<PluginInstallation | null> {
    return this.kv.get<PluginInstallation>(`${TOKEN_PREFIX}${accessToken}`, "json");
  }

  async getByUuid(userUuid: string): Promise<PluginInstallation | null> {
    const raw = await this.kv.get(`${UUID_PREFIX}${userUuid}`, "text");
    if (!raw) return null;
    if (raw.startsWith("{")) {
      return JSON.parse(raw) as PluginInstallation;
    }
    // Backward compatibility with pointer-only values
    return this.getByToken(raw);
  }

  async deleteByToken(accessToken: string): Promise<void> {
    const existing = await this.getByToken(accessToken);
    const ops: Promise<void>[] = [
      this.kv.delete(`${TOKEN_PREFIX}${accessToken}`),
      this.kv.delete(`${CACHE_PREFIX}${accessToken}`),
      this.kv.delete(`${LAST_MARKUP_PREFIX}${accessToken}`),
    ];
    if (existing?.userUuid) {
      ops.push(
        this.kv.delete(`${UUID_PREFIX}${existing.userUuid}`),
        this.kv.delete(`${CACHE_PREFIX}${existing.userUuid}`),
        this.kv.delete(`${LAST_MARKUP_PREFIX}${existing.userUuid}`),
      );
    }
    await Promise.all(ops);
  }

  async deleteByUuid(userUuid: string): Promise<void> {
    const existing = await this.getByUuid(userUuid);
    const ops: Promise<void>[] = [
      this.kv.delete(`${UUID_PREFIX}${userUuid}`),
      this.kv.delete(`${CACHE_PREFIX}${userUuid}`),
      this.kv.delete(`${LAST_MARKUP_PREFIX}${userUuid}`),
    ];
    if (existing?.accessToken) {
      ops.push(
        this.kv.delete(`${TOKEN_PREFIX}${existing.accessToken}`),
        this.kv.delete(`${CACHE_PREFIX}${existing.accessToken}`),
        this.kv.delete(`${LAST_MARKUP_PREFIX}${existing.accessToken}`),
      );
    }
    await Promise.all(ops);
  }

  async getCachedData(userUuid: string): Promise<CachedMetricSnapshot | null> {
    return this.kv.get<CachedMetricSnapshot>(`${CACHE_PREFIX}${userUuid}`, "json");
  }

  async setCachedData(
    userUuid: string,
    cached: CachedMetricSnapshot,
    ttlSeconds: number,
  ): Promise<void> {
    if (ttlSeconds <= 0) return;
    // Workers KV requires expirationTtl >= 60 seconds
    const kvTtl = Math.max(60, Math.floor(ttlSeconds));
    await this.kv.put(`${CACHE_PREFIX}${userUuid}`, JSON.stringify(cached), {
      expirationTtl: kvTtl,
    });
  }

  async deleteCachedData(userUuid: string): Promise<void> {
    await this.kv.delete(`${CACHE_PREFIX}${userUuid}`);
  }

  async getLastMarkup(userUuid: string): Promise<LastMarkupCapture | null> {
    return this.kv.get<LastMarkupCapture>(`${LAST_MARKUP_PREFIX}${userUuid}`, "json");
  }

  async setLastMarkup(userUuid: string, capture: LastMarkupCapture): Promise<void> {
    await this.kv.put(`${LAST_MARKUP_PREFIX}${userUuid}`, JSON.stringify(capture), {
      expirationTtl: LAST_MARKUP_TTL_SECONDS,
    });
  }
}
