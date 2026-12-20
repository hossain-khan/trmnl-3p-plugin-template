import { describe, expect, it, vi } from "vitest";
import { exchangeInstallCode, TokenExchangeError } from "../../src/core/trmnl/token.js";

describe("exchangeInstallCode", () => {
  it("POSTs form-encoded code without client_id/client_secret and returns access_token", async () => {
    const mockFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      expect(init?.method).toBe("POST");
      expect(init?.body).toBe("code=abc123");
      return new Response(JSON.stringify({ access_token: "tok_xyz" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as unknown as typeof fetch;

    const token = await exchangeInstallCode("abc123", "https://trmnl.com", mockFetch);
    expect(token).toBe("tok_xyz");
    expect(mockFetch).toHaveBeenCalledWith(
      "https://trmnl.com/oauth/token",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("throws TokenExchangeError when TRMNL returns HTTP 200 with { error: true }", async () => {
    const mockFetch = vi.fn(async () => {
      return new Response(JSON.stringify({ error: true, message: "invalid code" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as unknown as typeof fetch;

    await expect(
      exchangeInstallCode("bad-code", "https://trmnl.com", mockFetch),
    ).rejects.toThrow(TokenExchangeError);
  });

  it("throws TokenExchangeError on non-2xx HTTP responses", async () => {
    const mockFetch = vi.fn(async () => new Response("server error", { status: 500 })) as unknown as typeof fetch;

    await expect(
      exchangeInstallCode("abc123", "https://trmnl.com", mockFetch),
    ).rejects.toThrow(TokenExchangeError);
  });
});
