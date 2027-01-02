import { expect, test } from "bun:test";
import {
  beginAuthorization,
  configuration,
  exchange,
  finishAuthorization,
  identifyAccount,
  refresh,
} from "../src";

test("Microsoft requires HTTPS, S256, scoped renewable Graph tokens and a verified account", async () => {
  const env = {
    WORKFLOW_ENV: "local",
    OAUTH_WEB_ORIGIN: "http://127.0.0.1:3000",
    OAUTH_MICROSOFT_CLIENT_ID: "test",
    OAUTH_MICROSOFT_CLIENT_SECRET: "synthetic",
  };
  expect(() => configuration("microsoft", env)).toThrow();
  const p = configuration("microsoft", {
    ...env,
    OAUTH_MICROSOFT_REDIRECT_URI:
      "https://auth.example.org/oauth/callback/microsoft",
  });
  const binding = "x".repeat(43);
  const { url, digest } = beginAuthorization(p, binding);
  const params = new URL(url).searchParams;
  expect(params.get("scope")).toBe("offline_access User.Read");
  expect(params.get("code_challenge_method")).toBe("S256");
  const { fields } = await finishAuthorization(
    p,
    params.get("state"),
    binding,
    "source",
    async (value) => value === digest,
  );
  expect(fields.grant_type).toBe("authorization_code");
  const response = {
    access_token: "a".repeat(3100),
    refresh_token: "r".repeat(1500),
    expires_in: 3600,
    token_type: "Bearer",
    scope: "User.Read",
  };
  const grant = await exchange(p, fields, undefined, async (target, init) => {
    expect(target).toBe(p.token);
    expect(init.redirect).toBe("error");
    expect(new URLSearchParams(init.body).has("code_verifier")).toBe(true);
    return Response.json(response);
  });
  expect(
    (
      await identifyAccount("microsoft", grant, async (target) => {
        expect(new URL(target).hostname).toBe("graph.microsoft.com");
        return Response.json({
          id: "abc123456",
          userPrincipalName: "test@example.org",
        });
      })
    ).subject,
  ).toBe("abc123456");
  for (const scope of ["User.Read Mail.Read", "", undefined]) {
    await expect(
      refresh(p, { ...grant, expiresAt: 1 }, async () =>
        Response.json({ ...response, scope }),
      ),
    ).rejects.toThrow();
  }
});
