import type { CachedMetricSnapshot, PluginInstallation } from "./trmnl/types.js";

/**
 * Platform-agnostic persistence layer for TRMNL Third Party plugin installations.
 *
 * Implement this interface to deploy on Cloudflare Workers KV, D1, Durable Objects,
 * Upstash Redis / Vercel KV, Postgres, etc.
 */
export interface PluginStore {
  saveByToken(installation: PluginInstallation): Promise<void>;
  getByToken(accessToken: string): Promise<PluginInstallation | null>;
  getByUuid(userUuid: string): Promise<PluginInstallation | null>;
  deleteByToken(accessToken: string): Promise<void>;
  deleteByUuid(userUuid: string): Promise<void>;
  getCachedData(userUuid: string): Promise<CachedMetricSnapshot | null>;
  setCachedData(
    userUuid: string,
    cached: CachedMetricSnapshot,
    ttlSeconds: number,
  ): Promise<void>;
  deleteCachedData(userUuid: string): Promise<void>;
}

/**
 * In-memory PluginStore for unit tests and local simulation.
 */
export class MemoryPluginStore implements PluginStore {
  private readonly byToken = new Map<string, PluginInstallation>();
  private readonly tokenByUuid = new Map<string, string>();
  private readonly cache = new Map<string, { value: CachedMetricSnapshot; expiresAt: number }>();

  async saveByToken(installation: PluginInstallation): Promise<void> {
    const copy = structuredClone(installation);
    this.byToken.set(copy.accessToken, copy);
    if (copy.userUuid) {
      this.tokenByUuid.set(copy.userUuid, copy.accessToken);
    }
  }

  async getByToken(accessToken: string): Promise<PluginInstallation | null> {
    const found = this.byToken.get(accessToken);
    return found ? structuredClone(found) : null;
  }

  async getByUuid(userUuid: string): Promise<PluginInstallation | null> {
    const token = this.tokenByUuid.get(userUuid);
    if (!token) return null;
    return this.getByToken(token);
  }

  async deleteByToken(accessToken: string): Promise<void> {
    const existing = this.byToken.get(accessToken);
    if (existing?.userUuid) {
      this.tokenByUuid.delete(existing.userUuid);
      this.cache.delete(existing.userUuid);
    }
    this.byToken.delete(accessToken);
  }

  async deleteByUuid(userUuid: string): Promise<void> {
    const token = this.tokenByUuid.get(userUuid);
    this.tokenByUuid.delete(userUuid);
    this.cache.delete(userUuid);
    if (token) {
      this.byToken.delete(token);
    }
  }

  async getCachedData(userUuid: string): Promise<CachedMetricSnapshot | null> {
    const entry = this.cache.get(userUuid);
    if (!entry) return null;
    if (Date.now() >= entry.expiresAt) {
      this.cache.delete(userUuid);
      return null;
    }
    return structuredClone(entry.value);
  }

  async setCachedData(
    userUuid: string,
    cached: CachedMetricSnapshot,
    ttlSeconds: number,
  ): Promise<void> {
    if (ttlSeconds <= 0) return;
    this.cache.set(userUuid, {
      value: structuredClone(cached),
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async deleteCachedData(userUuid: string): Promise<void> {
    this.cache.delete(userUuid);
  }
}
