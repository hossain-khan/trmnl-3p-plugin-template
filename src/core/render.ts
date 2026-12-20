import sharedLiquid from "../views/shared.liquid";
import fullLiquid from "../views/full.liquid";
import halfHorizontalLiquid from "../views/half_horizontal.liquid";
import halfVerticalLiquid from "../views/half_vertical.liquid";
import quadrantLiquid from "../views/quadrant.liquid";
import type {
  MetricSnapshot,
  PluginInstallation,
  TrmnlMarkupMetadata,
  TrmnlMarkupResponse,
} from "./trmnl/types.js";

/**
 * Prepend `shared.liquid` to each layout.
 *
 * Official TRMNL Screen Generation docs document `markup`, `markup_half_horizontal`,
 * `markup_half_vertical`, `markup_quadrant`, and `merge_variables` (without a `shared`
 * key), so prepending shared markup server-side is guaranteed to work in production
 * as well as in `trmnlp`.
 */
const COMPOSED_VIEWS = {
  markup: `${sharedLiquid}\n${fullLiquid}`,
  markup_half_horizontal: `${sharedLiquid}\n${halfHorizontalLiquid}`,
  markup_half_vertical: `${sharedLiquid}\n${halfVerticalLiquid}`,
  markup_quadrant: `${sharedLiquid}\n${quadrantLiquid}`,
} as const;

function parseNumber(val: string | number | undefined): number | undefined {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function formatLocalTime(nowMs: number, utcOffsetSeconds: number): string {
  const shifted = new Date(nowMs + utcOffsetSeconds * 1000);
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mm = String(shifted.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function detectFrameDevice(metadata?: TrmnlMarkupMetadata): boolean {
  const model = metadata?.device?.model?.toLowerCase();
  if (model === "frame") return true;
  const width = parseNumber(metadata?.device?.width) ?? 0;
  const height = parseNumber(metadata?.device?.height) ?? 0;
  return width >= 2000 || height >= 2000;
}

/**
 * Build the TRMNL Screen Generation JSON response.
 *
 * Remember: in Third Party plugins, TRMNL's Liquid renderer ONLY exposes
 * `merge_variables` (NOT `trmnl.*` globals). Therefore we compute all
 * user/device/preference-derived values here on the server.
 */
export function buildMarkupResponse(params: {
  pluginName: string;
  installation: PluginInstallation;
  snapshot: MetricSnapshot;
  metadata?: TrmnlMarkupMetadata;
  nowMs?: number;
}): TrmnlMarkupResponse {
  const {
    pluginName,
    installation,
    snapshot,
    metadata,
    nowMs = Date.now(),
  } = params;

  const prefs = installation.preferences;
  const firstName =
    metadata?.user?.first_name?.trim() || installation.firstName?.trim() || "";
  const instanceName = metadata?.plugin_settings?.instance_name?.trim() || "";
  const utcOffset =
    parseNumber(metadata?.user?.utc_offset) ?? installation.utcOffset ?? 0;

  let resolvedTitle =
    prefs.customTitle.trim() || instanceName || snapshot.title || pluginName;
  if (prefs.showGreeting && firstName) {
    resolvedTitle = `Hi ${firstName} — ${resolvedTitle}`;
  }

  const localTime = formatLocalTime(nowMs, utcOffset);
  const resolvedInstance = snapshot.has_data
    ? snapshot.metadata?.trim() || `Updated ${localTime}`
    : "";

  const mergeVariables: Record<string, unknown> = {
    ...snapshot,
    show_details: prefs.showDetails,
    resolved_title: resolvedTitle,
    resolved_instance: resolvedInstance,
    is_frame: detectFrameDevice(metadata),
  };

  return {
    ...COMPOSED_VIEWS,
    merge_variables: mergeVariables,
  };
}
