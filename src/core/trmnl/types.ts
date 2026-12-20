export interface UserPreferences {
  /** Custom title bar label (overrides TRMNL instance_name when non-empty) */
  customTitle: string;
  /** Show trend chart and 3 secondary metrics on full/half views */
  showDetails: boolean;
  /** 3P-unique: personalize the screen with the user's first_name from TRMNL */
  showGreeting: boolean;
  /** 3P-unique: user-authored status/focus note shown beneath the hero metric */
  statusNote: string;
  /** Unit suffix appended to hero value (e.g. "", "%", "ms", "req/m") */
  metricUnit: string;
  /** 3P-unique: server-side data cache TTL in minutes (0 = no cache) */
  cacheTtlMinutes: number;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  customTitle: "",
  showDetails: true,
  showGreeting: false,
  statusNote: "",
  metricUnit: "",
  cacheTtlMinutes: 5,
};

export interface PluginInstallation {
  accessToken: string;
  userUuid: string | null;
  pluginSettingId: number | null;
  trmnlUserId: number | null;
  fullName: string | null;
  /** Stored only for optional greeting; email is intentionally not persisted by default */
  firstName: string | null;
  lastName: string | null;
  /** Indicates TRMNL included an email in the install webhook (value is not stored) */
  emailReceived: boolean;
  locale: string;
  timeZoneLabel: string | null;
  timeZoneIana: string;
  utcOffset: number;
  preferences: UserPreferences;
  installedAt: string;
  updatedAt: string;
  lastSeenAt: string;
}

export interface LastMarkupCapture {
  receivedAt: string;
  method: string;
  path: string;
  /** Sanitized request headers (Authorization Bearer token is masked) */
  headers: Record<string, string>;
  /** Exact flat form-encoded key/value pairs received from TRMNL */
  rawFormParams: Record<string, string>;
  userUuid?: string;
  trmnl: TrmnlMarkupMetadata;
}

export interface TrmnlInstallWebhookBody {
  user: {
    id: number;
    name?: string;
    email?: string;
    first_name?: string;
    last_name?: string;
    locale?: string;
    time_zone?: string;
    time_zone_iana?: string;
    utc_offset?: number;
    plugin_setting_id: number;
    uuid: string;
  };
}

export interface TrmnlUninstallWebhookBody {
  user_uuid: string;
}

export interface TrmnlMarkupMetadata {
  user?: {
    id?: string | number;
    name?: string;
    first_name?: string;
    last_name?: string;
    locale?: string;
    time_zone?: string;
    time_zone_iana?: string;
    utc_offset?: string | number;
  };
  device?: {
    id?: string | number;
    friendly_id?: string;
    model?: string;
    bit_depth?: string | number;
    firmware_version?: string;
    percent_charged?: string | number;
    wifi_strength?: string | number;
    height?: string | number;
    width?: string | number;
    orientation?: string;
    refresh_interval_seconds?: string | number;
    sleep_mode_enabled?: string | boolean;
    sleep_start_time?: string | number;
    sleep_end_time?: string | number;
  };
  system?: {
    timestamp_utc?: string | number;
  };
  plugin_settings?: {
    instance_name?: string;
    refresh_interval_minutes?: string | number;
  };
}

export interface TrmnlMarkupRequest {
  user_uuid?: string;
  trmnl?: TrmnlMarkupMetadata;
}

export interface TrmnlMarkupResponse {
  markup: string;
  markup_half_horizontal: string;
  markup_half_vertical: string;
  markup_quadrant: string;
  merge_variables: Record<string, unknown>;
}

export interface MetricSnapshot {
  has_data: boolean;
  title: string;
  value: string | number;
  status: "success" | "warning" | "error" | "info";
  status_label: string;
  status_description: string;
  metadata?: string;
  detail_1: string;
  detail_2: string;
  detail_3: string;
}

export interface CachedMetricSnapshot {
  fetchedAt: number;
  snapshot: MetricSnapshot;
}

export interface AppConfig {
  pluginName: string;
  pluginDescription: string;
  trmnlBaseUrl: string;
  clientId: string;
  sessionSecret: string;
  allowDevPreview: boolean;
  devAccessToken?: string;
  /** Show collapsible TRMNL 3P Debug Inspector on /settings (disable before production launch) */
  showDebugInspector: boolean;
}
