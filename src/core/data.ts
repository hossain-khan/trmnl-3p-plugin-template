import type { PluginStore } from "./store.js";
import type { MetricSnapshot, PluginInstallation } from "./trmnl/types.js";

export type MetricFetcher = (
  installation: PluginInstallation,
) => Promise<MetricSnapshot>;

/**
 * Default demo metric provider.
 *
 * Replace this function with your own upstream API call or database query.
 * Keep total latency well below TRMNL's 10-second markup timeout!
 */
export const defaultMetricFetcher: MetricFetcher = async (installation) => {
  const unit = installation.preferences.metricUnit;
  const rawValue = 42;
  const displayValue = unit ? `${rawValue}${unit}` : rawValue;

  const customNote = installation.preferences.statusNote.trim();
  const statusDescription =
    customNote || "All systems operational and reporting on schedule.";

  return {
    has_data: true,
    title: "Example Value",
    value: displayValue,
    status: "success",
    status_label: "Online",
    status_description: statusDescription,
    detail_1: "100",
    detail_2: "50",
    detail_3: "75",
  };
};

/**
 * Resolve metrics for an installation, honoring the user's server-side cache TTL.
 */
export async function loadMetricsWithCache(params: {
  installation: PluginInstallation;
  store: PluginStore;
  fetcher?: MetricFetcher;
  nowMs?: number;
}): Promise<{ snapshot: MetricSnapshot; fromCache: boolean }> {
  const {
    installation,
    store,
    fetcher = defaultMetricFetcher,
    nowMs = Date.now(),
  } = params;

  const ttlSeconds = Math.max(0, Math.floor(installation.preferences.cacheTtlMinutes * 60));
  const cacheKey = installation.userUuid ?? installation.accessToken;

  if (ttlSeconds > 0) {
    const cached = await store.getCachedData(cacheKey);
    if (cached && nowMs - cached.fetchedAt < ttlSeconds * 1000) {
      return { snapshot: cached.snapshot, fromCache: true };
    }
  }

  const snapshot = await fetcher(installation);

  if (ttlSeconds > 0) {
    await store.setCachedData(
      cacheKey,
      { fetchedAt: nowMs, snapshot },
      ttlSeconds,
    );
  }

  return { snapshot, fromCache: false };
}
