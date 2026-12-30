import { expect, test } from "bun:test";
import { parseTokens } from "../src";

test("normalize grants and discard untrusted fields", () => {
  expect(
    parseTokens(
      {
        access_token: "example",
        scope: "repo, user repo",
        expires_in: 60,
        extra: "hidden",
      },
      1000,
    ),
  ).toEqual({
    access: "example",
    expiresAt: 61000,
    refreshExpiresAt: null,
    scopes: ["repo", "user"],
  });
  for (const response of [
    {},
    { access_token: "bad value" },
    { access_token: "example", expires_in: -1 },
    { error: "hidden" },
  ])
    expect(() => parseTokens(response)).toThrow("Authorization failed");
});
