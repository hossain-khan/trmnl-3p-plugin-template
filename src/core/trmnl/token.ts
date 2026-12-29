export class TokenExchangeError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 502,
  ) {
    super(message);
    this.name = "TokenExchangeError";
  }
}

/**
 * Exchange a TRMNL installation `code` for a permanent `access_token`.
 *
 * Official TRMNL docs:
 * - POST https://trmnl.com/oauth/token with `Content-Type: application/x-www-form-urlencoded`
 * - Only `code` is required (no `client_id` or `client_secret`)
 * - On an invalid/missing code, TRMNL still responds with HTTP 200 and
 *   `{ "error": true, "message": "invalid code" }` — we check both HTTP status and JSON body.
 */
export async function exchangeInstallCode(
  code: string,
  trmnlBaseUrl: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = 8000,
): Promise<string> {
  const trimmedCode = code.trim();
  if (!trimmedCode) {
    throw new TokenExchangeError("Missing installation code", 400);
  }

  const endpoint = `${trmnlBaseUrl.replace(/\/+$/, "")}/oauth/token`;
  const body = new URLSearchParams({ code: trimmedCode }).toString();

  let res: Response;
  try {
    res = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    throw new TokenExchangeError(
      isTimeout ? "TRMNL token endpoint timed out" : "Failed to reach TRMNL token endpoint",
      502,
    );
  }

  if (!res.ok) {
    throw new TokenExchangeError(
      `TRMNL token endpoint responded with HTTP ${res.status}`,
      502,
    );
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new TokenExchangeError("TRMNL token endpoint returned invalid JSON", 502);
  }

  if (typeof data !== "object" || data === null) {
    throw new TokenExchangeError("TRMNL token endpoint returned unexpected payload", 502);
  }

  const payload = data as { access_token?: unknown; error?: unknown; message?: unknown };
  if (payload.error) {
    const msg =
      typeof payload.message === "string" ? payload.message : "TRMNL rejected installation code";
    throw new TokenExchangeError(msg, 400);
  }

  if (typeof payload.access_token !== "string" || payload.access_token.length === 0) {
    throw new TokenExchangeError("TRMNL token response missing access_token", 502);
  }

  return payload.access_token;
}
