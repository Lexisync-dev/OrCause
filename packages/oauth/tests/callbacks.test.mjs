import { expect, test } from "bun:test";
import { beginAuthorization, configuration, finishAuthorization } from "../src";

const env = {
  WORKFLOW_ENV: "local",
  OAUTH_WEB_ORIGIN: "http://127.0.0.1:3000",
  OAUTH_SLACK_CLIENT_ID: "demo",
  OAUTH_SLACK_CLIENT_SECRET: "private",
  OAUTH_GITHUB_CLIENT_ID: "demo",
  OAUTH_GITHUB_CLIENT_SECRET: "private",
  OAUTH_SLACK_REDIRECT_URI: "https://oauth.example.org/oauth/callback/slack",
};
test("callback overrides are provider specific and bound through exchange", async () => {
  const p = configuration("slack", env);
  expect(p.origin).toBe(env.OAUTH_WEB_ORIGIN);
  expect(configuration("github", env).redirect).toBe(
    env.OAUTH_WEB_ORIGIN + "/oauth/callback/github",
  );
  const binding = "a".repeat(43);
  const { digest, url } = beginAuthorization(p, binding);
  const query = new URL(url).searchParams;
  expect(query.get("redirect_uri")).toBe(env.OAUTH_SLACK_REDIRECT_URI);
  const finish = (provider) =>
    finishAuthorization(
      provider,
      query.get("state"),
      binding,
      "example",
      async (d) => (d === digest ? true : undefined),
    );
  await expect(
    finish(
      configuration("slack", {
        ...env,
        OAUTH_WEB_ORIGIN: "http://localhost:3000",
      }),
    ),
  ).rejects.toThrow();
  expect((await finish(p)).fields.redirect_uri).toBe(p.redirect);
});
test("reject insecure or mismatched callbacks", () => {
  for (const uri of [
    "http://example.org/oauth/callback/slack",
    "https://foo@example.org/oauth/callback/slack",
    "https://example.org/oauth/callback/github",
    env.OAUTH_SLACK_REDIRECT_URI + "?next=bad",
    env.OAUTH_SLACK_REDIRECT_URI + "#hash",
    "",
  ])
    expect(() =>
      configuration("slack", { ...env, OAUTH_SLACK_REDIRECT_URI: uri }),
    ).toThrow();
  expect(() =>
    configuration("slack", { ...env, WORKFLOW_ENV: "production" }),
  ).toThrow();
});
