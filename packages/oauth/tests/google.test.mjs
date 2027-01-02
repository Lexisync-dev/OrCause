import { expect, test } from "bun:test";
import {
  beginAuthorization,
  configuration,
  exchange,
  finishAuthorization,
  identifyAccount,
  refresh,
} from "../src";

const env = {
  WORKFLOW_ENV: "local",
  OAUTH_WEB_ORIGIN: "http://127.0.0.1:3000",
  OAUTH_GOOGLE_CLIENT_ID: "sample.apps.googleusercontent.com",
  OAUTH_GOOGLE_CLIENT_SECRET: "test-client-secret",
};
const provider = configuration("google", env);
const response = {
  token_type: "Bearer",
  scope: "openid https://www.googleapis.com/auth/userinfo.email",
  expires_in: 3600,
  access_token: "synthetic-access",
  refresh_token: "synthetic-refresh",
};
test("Google uses a bound offline code and retains the refresh token when omitted", async () => {
  expect(() =>
    configuration("google", { ...env, WORKFLOW_ENV: "production" }),
  ).toThrow();
  const binding = "a".repeat(43);
  const { digest, url } = beginAuthorization(provider, binding);
  const params = new URL(url).searchParams;
  expect(params.get("access_type")).toBe("offline");
  expect(params.get("scope")).toBe("openid email");
  expect(params.get("code_challenge_method")).toBe("S256");
  const { fields } = await finishAuthorization(
    provider,
    params.get("state"),
    binding,
    "4/example",
    async (id) => id === digest,
  );
  expect(fields.grant_type).toBe("authorization_code");
  expect(fields.code_verifier).toHaveLength(43);
  const tokens = await exchange(provider, fields, undefined, async () =>
    Response.json(response),
  );
  expect(tokens.scopes).toEqual(["openid", "email"]);
  const rotated = await refresh(
    provider,
    { ...tokens, expiresAt: 1 },
    async (endpoint, init) => {
      expect(endpoint).toBe("https://oauth2.googleapis.com/token");
      expect(new URLSearchParams(init.body).get("grant_type")).toBe(
        "refresh_token",
      );
      return Response.json({
        token_type: "Bearer",
        expires_in: 3600,
        access_token: "replacement",
      });
    },
  );
  expect(rotated.refresh).toBe(response.refresh_token);
  expect(rotated.access).toBe("replacement");
});
test("Google rejects overbroad or incomplete grants and unverified accounts", async () => {
  for (const patch of [
    { refresh_token: undefined },
    { scope: "openid" },
    { scope: "openid email profile" },
    { token_type: "bot" },
  ]) {
    await expect(
      exchange(provider, {}, undefined, async () =>
        Response.json({ ...response, ...patch }),
      ),
    ).rejects.toThrow();
  }
  const tokens = await exchange(provider, {}, undefined, async () =>
    Response.json(response),
  );
  const user = {
    email: "test@example.org",
    sub: "12345",
    email_verified: true,
  };
  const identify = (patch) =>
    identifyAccount("google", tokens, async (url) => {
      expect(url).toBe("https://openidconnect.googleapis.com/v1/userinfo");
      return Response.json({ ...user, ...patch });
    });
  await expect(identify({ email_verified: false })).rejects.toThrow();
  expect(await identify({})).toEqual({
    subject: user.sub,
    account: user.email,
  });
});

test("combined Google consent binds both permissions and refresh keeps the exact grant", async () => {
  const both = configuration("google", env, ["gmail", "sheets"]);
  expect(both.scopes).toEqual(
    configuration("google", env, ["sheets", "gmail"]).scopes,
  );
  expect(both.scopes).toEqual([
    "openid",
    "email",
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/gmail.send",
  ]);
  for (const invalid of [
    ["gmail", "gmail"],
    ["unsupportedService"],
    ["__proto__"],
  ])
    expect(() => configuration("google", env, invalid)).toThrow();
  const binding = "b".repeat(43);
  const { url, digest } = beginAuthorization(both, binding);
  const params = new URL(url).searchParams;
  expect(params.get("scope")).toBe(both.scopes.join(" "));
  await expect(
    finishAuthorization(
      configuration("google", env, "gmail"),
      params.get("state"),
      binding,
      "code",
      async (key) => key === digest,
    ),
  ).rejects.toThrow();
  const grant = await exchange(both, {}, undefined, async () =>
    Response.json({ ...response, scope: both.scopes.join(" ") }),
  );
  const renew = (scope) =>
    refresh(both, { ...grant, expiresAt: 1 }, async () =>
      Response.json({ ...response, scope }),
    );
  expect((await renew(undefined)).scopes).toEqual(both.scopes);
  for (const scope of [
    both.scopes.slice(0, -1).join(" "),
    `${both.scopes.join(" ")} profile`,
  ])
    await expect(renew(scope)).rejects.toThrow();
});
test("Google service expansion is opt-in and each capability is bound to consent", async () => {
  const selected = configuration("google", env, [
    "gmailMetadata",
    "calendar",
    "drive",
  ]);
  expect(selected.scopes.slice(2)).toEqual(
    ["drive.file", "calendar.readonly", "gmail.metadata"].map(
      (name) => `https://www.googleapis.com/auth/${name}`,
    ),
  );
  expect(provider.scopes).toEqual(["openid", "email"]);
  const result = await exchange(selected, {}, undefined, async () =>
    Response.json({ ...response, scope: selected.scopes.join(" ") }),
  );
  expect(result.scopes).toEqual(selected.scopes);
  await expect(
    exchange(selected, {}, undefined, async () =>
      Response.json({
        ...response,
        scope: selected.scopes.slice(0, -1).join(" "),
      }),
    ),
  ).rejects.toThrow();
});
