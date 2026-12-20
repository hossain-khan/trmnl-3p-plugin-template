import type { TrmnlMarkupMetadata, TrmnlMarkupRequest } from "./types.js";

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Parse an `application/x-www-form-urlencoded` body with Rails/PHP-style
 * nested bracket keys (e.g. `trmnl[device][width]=800`) into a nested object.
 *
 * TRMNL sends `POST /markup` as form-encoded bracket params rather than JSON.
 */
export function parseBracketForm(rawBody: string): Record<string, unknown> {
  const params = new URLSearchParams(rawBody);
  const root: Record<string, unknown> = Object.create(null);

  for (const [rawKey, value] of params.entries()) {
    const segments = splitBracketKey(rawKey);
    if (segments.length === 0) continue;
    if (segments.some((seg) => FORBIDDEN_KEYS.has(seg))) continue;

    let cursor: Record<string, unknown> = root;
    for (let i = 0; i < segments.length - 1; i++) {
      const seg = segments[i]!;
      const existing = cursor[seg];
      if (typeof existing !== "object" || existing === null) {
        const next: Record<string, unknown> = Object.create(null);
        cursor[seg] = next;
        cursor = next;
      } else {
        cursor = existing as Record<string, unknown>;
      }
    }
    const leaf = segments[segments.length - 1]!;
    cursor[leaf] = value;
  }

  return toPlainObject(root);
}

function splitBracketKey(key: string): string[] {
  const trimmed = key.trim();
  if (!trimmed) return [];
  const firstBracket = trimmed.indexOf("[");
  if (firstBracket === -1) return [trimmed];

  const segments: string[] = [];
  const head = trimmed.slice(0, firstBracket);
  if (head) segments.push(head);

  const re = /\[([^\]]*)\]/g;
  re.lastIndex = firstBracket;
  let match: RegExpExecArray | null;
  while ((match = re.exec(trimmed)) !== null) {
    if (match[1]) segments.push(match[1]);
  }
  return segments;
}

function toPlainObject(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] =
      typeof v === "object" && v !== null
        ? toPlainObject(v as Record<string, unknown>)
        : v;
  }
  return out;
}

export function parseMarkupRequest(rawBody: string): TrmnlMarkupRequest {
  const parsed = parseBracketForm(rawBody);
  return {
    user_uuid: typeof parsed.user_uuid === "string" ? parsed.user_uuid : undefined,
    trmnl:
      typeof parsed.trmnl === "object" && parsed.trmnl !== null
        ? (parsed.trmnl as TrmnlMarkupMetadata)
        : undefined,
  };
}
