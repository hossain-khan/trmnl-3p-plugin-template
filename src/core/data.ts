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

const DEFAULT_FETCH_TIMEOUT_MS = 7000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  if (timeoutMs <= 0) return promise;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Upstream metric fetch timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function buildFallbackSnapshot(): MetricSnapshot {
  return {
    has_data: false,
    title: "Service Unavailable",
    value: "—",
    status: "warning",
    status_label: "Offline",
    status_description: "Unable to load live data right now. Will retry on next refresh.",
    detail_1: "—",
    detail_2: "—",
    detail_3: "—",
  };
}

/**
 * Resolve metrics for an installation, honoring the user's server-side cache TTL.
 *
 * Keeps `/markup` resilient under TRMNL's 10-second budget: if the upstream fetcher
 * throws or times out, serves stale cached data when available or a clean
 * `has_data: false` fallback snapshot.
 */
export async function loadMetricsWithCache(params: {
  installation: PluginInstallation;
  store: PluginStore;
  fetcher?: MetricFetcher;
  nowMs?: number;
  timeoutMs?: number;
}): Promise<{ snapshot: MetricSnapshot; fromCache: boolean }> {
  const {
    installation,
    store,
    fetcher = defaultMetricFetcher,
    nowMs = Date.now(),
    timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
  } = params;

  const ttlSeconds = Math.max(0, Math.floor(installation.preferences.cacheTtlMinutes * 60));
  const cacheKey = installation.userUuid ?? installation.accessToken;
  const cached = ttlSeconds > 0 ? await store.getCachedData(cacheKey) : null;

  if (cached && nowMs - cached.fetchedAt < ttlSeconds * 1000) {
    return { snapshot: cached.snapshot, fromCache: true };
  }

  let snapshot: MetricSnapshot;
  try {
    snapshot = await withTimeout(fetcher(installation), timeoutMs);
  } catch (err) {
    console.error(
      JSON.stringify({
        level: "error",
        component: "loadMetricsWithCache",
        error: err instanceof Error ? err.name : "Error",
        message: err instanceof Error ? err.message : "Metric fetch failed",
        usedStaleCache: Boolean(cached),
      }),
    );
    if (cached) {
      return { snapshot: cached.snapshot, fromCache: true };
    }
    return { snapshot: buildFallbackSnapshot(), fromCache: false };
  }

  if (ttlSeconds > 0) {
    await store.setCachedData(
      cacheKey,
      { fetchedAt: nowMs, snapshot },
      ttlSeconds,
    );
  }

  return { snapshot, fromCache: false };
}
