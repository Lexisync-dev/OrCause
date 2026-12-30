import { expect, test } from "bun:test";
import { availableProviders, configuration } from "../src";

const env = {
  WORKFLOW_ENV: "local",
  OAUTH_WEB_ORIGIN: "http://localhost:3000",
  OAUTH_GITHUB_CLIENT_ID: "id",
  OAUTH_GITHUB_CLIENT_SECRET: "private",
  OAUTH_SLACK_CLIENT_ID: "id",
  OAUTH_SLACK_CLIENT_SECRET: "private",
};
test("only expose configured providers and safe origin and scopes", () => {
  expect(availableProviders(env)).toEqual([
    { id: "github", origin: env.OAUTH_WEB_ORIGIN, scopes: ["public_repo"] },
  ]);
  expect(availableProviders({ ...env, WORKFLOW_ENV: "production" })).toEqual(
    [],
  );
  expect(
    availableProviders({ ...env, OAUTH_WEB_ORIGIN: "https://example.org" }),
  ).toHaveLength(2);
  for (const origin of [
    "https://user:password@example.org",
    "https://example.org/path",
    "http://example.org",
  ])
    expect(() =>
      configuration("github", { ...env, OAUTH_WEB_ORIGIN: origin }),
    ).toThrow();
  expect(() =>
    configuration("github", { ...env, OAUTH_GITHUB_SCOPE: "admin:org" }),
  ).toThrow();
});
