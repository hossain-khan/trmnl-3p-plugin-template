import { describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "../../src/core/trmnl/session.js";

describe("HMAC session cookies", () => {
  const secret = "test-secret-with-plenty-of-entropy-123456";

  it("creates and verifies a valid session token", async () => {
    const token = await createSessionToken("uuid-1", secret, 1_000);
    const payload = await verifySessionToken(token, secret, 1_100);
    expect(payload?.uuid).toBe("uuid-1");
  });

  it("rejects tampered tokens", async () => {
    const token = await createSessionToken("uuid-1", secret, 1_000);
    const tampered = `${token.slice(0, -2)}xx`;
    expect(await verifySessionToken(tampered, secret, 1_100)).toBeNull();
  });

  it("rejects expired tokens", async () => {
    const token = await createSessionToken("uuid-1", secret, 1_000);
    expect(await verifySessionToken(token, secret, 1_000 + 3600)).toBeNull();
  });
});
