import { expect, test } from "bun:test";
import { configuration, parseTokens, providerRequest, refresh } from "../src";

const provider = configuration("github", {
  OAUTH_GITHUB_CLIENT_ID: "id",
  OAUTH_GITHUB_CLIENT_SECRET: "fixture",
  OAUTH_WEB_ORIGIN: "https://example.org",
});
test("refresh rotates the grant, preserves omitted scopes and never follows redirects", async () => {
  const grant = parseTokens({
    access_token: "old",
    refresh_token: "rotate",
    scope: "repo",
    expires_in: 30,
  });
  let calls = 0;
  const transport = async (url, init) => {
    calls++;
    expect(url).toBe(provider.token);
    expect(init.redirect).toBe("error");
    expect(new URLSearchParams(init.body).get("grant_type")).toBe(
      "refresh_token",
    );
    return Response.json({
      token_type: "bearer",
      access_token: "new",
      refresh_token: "next",
      expires_in: 600,
    });
  };
  const next = await refresh(provider, grant, transport);
  expect(next).toMatchObject({
    access: "new",
    refresh: "next",
    scopes: ["repo"],
  });
  expect(await refresh(provider, next, transport)).toBe(next);
  for (const options of [{ refresh: undefined }, { refreshExpiresAt: 1 }])
    await expect(
      refresh(provider, { ...grant, ...options }, transport),
    ).rejects.toThrow();
  expect(calls).toBe(1);
});
test("reject malformed or oversized provider responses without leaking details", async () => {
  for (const mock of [
    async () => Response.json({ error: "fixture" }),
    async () => Response.json({ value: "x".repeat(65536) }),
    async () => {
      throw Error("fixture");
    },
  ])
    await expect(providerRequest("fixed", {}, mock)).rejects.toThrow(
      "Authorization failed",
    );
});
