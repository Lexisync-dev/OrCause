import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { beginAuthorization, configuration, finishAuthorization } from "../src";

const env = {
  OAUTH_WEB_ORIGIN: "https://example.org",
  OAUTH_GITHUB_CLIENT_ID: "id",
  OAUTH_GITHUB_CLIENT_SECRET: "private",
  OAUTH_SLACK_CLIENT_ID: "id",
  OAUTH_SLACK_CLIENT_SECRET: "private",
};
const github = configuration("github", env),
  slack = configuration("slack", env),
  binding = "a".repeat(43);
test("authorization binds provider, origin, browser and PKCE verifier to one callback", async () => {
  const { url, digest } = beginAuthorization(github, binding);
  const query = new URL(url).searchParams,
    state = query.get("state");
  expect(url).not.toContain("private");
  expect(url).not.toContain(binding);
  let consumed = false;
  async function take(value) {
    if (value !== digest || consumed) return;
    consumed = true;
    return { name: "Demo" };
  }
  for (const [p, b] of [
    [slack, binding],
    [github, "b".repeat(43)],
    [{ ...github, redirect: "https://other.example" }, binding],
  ])
    await expect(
      finishAuthorization(p, state, b, "code", take),
    ).rejects.toThrow();
  const { fields } = await finishAuthorization(
    github,
    state,
    binding,
    "code",
    take,
  );
  expect(
    createHash("sha256").update(fields.code_verifier).digest("base64url"),
  ).toBe(query.get("code_challenge"));
  await expect(
    finishAuthorization(github, state, binding, "code", take),
  ).rejects.toThrow();
});
test("denied authorization consumes state", async () => {
  const { url } = beginAuthorization(slack, binding);
  const query = new URL(url).searchParams;
  expect(query.has("code_challenge")).toBe(false);
  let consumed = false;
  await expect(
    finishAuthorization(slack, query.get("state"), binding, "", async () => {
      consumed = true;
      return {};
    }),
  ).rejects.toThrow();
  expect(consumed).toBe(true);
});
