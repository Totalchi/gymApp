import { afterEach, describe, expect, it, vi } from "vitest";
import { createServerClient } from "@supabase/ssr";
import { cookieOwner } from "./authCookie";

const session = (name: string) => ({ user: { id: "abc-123", user_metadata: { name } } });
const encode = (value: unknown) =>
  "base64-" + Buffer.from(JSON.stringify(value)).toString("base64url");

describe("cookieOwner", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("reads whole, chunked and plain cookies next to others", () => {
    const value = encode(session("Zoë 💪"));
    expect(cookieOwner("lang=nl; sb-x-auth-token=" + value, "sb-x-auth-token")).toBe("abc-123");
    expect(
      cookieOwner(
        `sb-x-auth-token.1=${value.slice(40)}; lang=nl; sb-x-auth-token.0=${value.slice(0, 40)}`,
        "sb-x-auth-token",
      ),
    ).toBe("abc-123");
    expect(
      cookieOwner(
        "sb-x-auth-token=" + encodeURIComponent(JSON.stringify(session("a"))),
        "sb-x-auth-token",
      ),
    ).toBe("abc-123");
  });
  it("matches what the login library really writes", async () => {
    // Node 20 heeft geen WebSocket; de bibliotheek wil er een zien, ook zonder realtime.
    vi.stubGlobal("WebSocket", class {});
    const jar = new Map<string, string>();
    const token = [{ alg: "HS256" }, { sub: "abc-123", exp: 4102444800 }, "x"]
      .map((p) => Buffer.from(JSON.stringify(p)).toString("base64url"))
      .join(".");
    const user = { id: "abc-123", user_metadata: { bio: "é".repeat(4000) } };
    const db = createServerClient("https://x.example.test", "key", {
      cookies: {
        getAll: () => [...jar].map(([name, value]) => ({ name, value })),
        setAll: (list: { name: string; value: string }[]) =>
          list.forEach((c) => jar.set(c.name, c.value)),
      },
      global: { fetch: async () => Response.json(user) },
    });
    await db.auth.setSession({ access_token: token, refresh_token: "r" });
    expect(jar.size).toBeGreaterThan(1);
    const header = [...jar].map(([k, v]) => k + "=" + encodeURIComponent(v)).join("; ");
    expect(cookieOwner(header, "sb-x-auth-token")).toBe("abc-123");
  });
  it("returns nothing for missing or broken cookies", () => {
    expect(cookieOwner("", "sb-x-auth-token")).toBe("");
    expect(cookieOwner("sb-x-auth-token=base64-%%%", "sb-x-auth-token")).toBe("");
    expect(cookieOwner("sb-x-auth-token=null", "sb-x-auth-token")).toBe("");
  });
});
