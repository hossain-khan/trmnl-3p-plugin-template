import type { PluginStore } from "../../core/store.js";
import type { CachedMetricSnapshot, PluginInstallation } from "../../core/trmnl/types.js";

const TOKEN_PREFIX = "install:token:";
const UUID_PREFIX = "install:uuid:";
const CACHE_PREFIX = "cache:data:";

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
    const ops: Promise<void>[] = [
      this.kv.put(`${TOKEN_PREFIX}${installation.accessToken}`, JSON.stringify(installation)),
    ];
    if (installation.userUuid) {
      ops.push(this.kv.put(`${UUID_PREFIX}${installation.userUuid}`, installation.accessToken));
    }
    await Promise.all(ops);
  }

  async getByToken(accessToken: string): Promise<PluginInstallation | null> {
    return this.kv.get<PluginInstallation>(`${TOKEN_PREFIX}${accessToken}`, "json");
  }

  async getByUuid(userUuid: string): Promise<PluginInstallation | null> {
    const token = await this.kv.get(`${UUID_PREFIX}${userUuid}`, "text");
    if (!token) return null;
    return this.getByToken(token);
  }

  async deleteByToken(accessToken: string): Promise<void> {
    const existing = await this.getByToken(accessToken);
    const ops: Promise<void>[] = [this.kv.delete(`${TOKEN_PREFIX}${accessToken}`)];
    if (existing?.userUuid) {
      ops.push(
        this.kv.delete(`${UUID_PREFIX}${existing.userUuid}`),
        this.kv.delete(`${CACHE_PREFIX}${existing.userUuid}`),
      );
    }
    ops.push(this.kv.delete(`${CACHE_PREFIX}${accessToken}`));
    await Promise.all(ops);
  }

  async deleteByUuid(userUuid: string): Promise<void> {
    const token = await this.kv.get(`${UUID_PREFIX}${userUuid}`, "text");
    const ops: Promise<void>[] = [
      this.kv.delete(`${UUID_PREFIX}${userUuid}`),
      this.kv.delete(`${CACHE_PREFIX}${userUuid}`),
    ];
    if (token) {
      ops.push(
        this.kv.delete(`${TOKEN_PREFIX}${token}`),
        this.kv.delete(`${CACHE_PREFIX}${token}`),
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
}
