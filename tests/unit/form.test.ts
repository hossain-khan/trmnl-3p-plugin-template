import { describe, expect, it } from "vitest";
import { parseBracketForm, parseMarkupRequest } from "../../src/core/trmnl/form.js";

describe("parseBracketForm", () => {
  it("parses nested TRMNL bracket-encoded form bodies", () => {
    const raw =
      "user_uuid=abc-123&trmnl[user][first_name]=Jim&trmnl[device][width]=800&trmnl[device][height]=480&trmnl[plugin_settings][instance_name]=Upcoming+Assignments";
    const parsed = parseMarkupRequest(raw);

    expect(parsed.user_uuid).toBe("abc-123");
    expect(parsed.trmnl?.user?.first_name).toBe("Jim");
    expect(parsed.trmnl?.device?.width).toBe("800");
    expect(parsed.trmnl?.device?.height).toBe("480");
    expect(parsed.trmnl?.plugin_settings?.instance_name).toBe("Upcoming Assignments");
  });

  it("ignores prototype pollution keys", () => {
    const raw = "__proto__[polluted]=yes&constructor[prototype][x]=1&user_uuid=safe";
    const parsed = parseBracketForm(raw);

    expect(parsed.user_uuid).toBe("safe");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("handles empty bodies gracefully", () => {
    const parsed = parseMarkupRequest("");
    expect(parsed.user_uuid).toBeUndefined();
    expect(parsed.trmnl).toBeUndefined();
  });
});
