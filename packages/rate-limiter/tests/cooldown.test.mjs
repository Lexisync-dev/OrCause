import { expect, test } from "bun:test";
import {
  cooldown,
  githubPolicy,
  httpPolicy,
  observe,
  retryAfter,
  slackPolicy,
} from "../src";

const now = Date.UTC(2026, 11, 30);
const github = githubPolicy("a", "read");
const slack = slackPolicy("b", "auth.test");
const http = httpPolicy({ method: "GET", url: "https://example.org" });
const check = (policy, status, headers) =>
  cooldown(policy, { status, headers: new Headers(headers) }, now);
test("cooldowns use the longest applicable deadline and never turn ordinary errors into quota waits", () => {
  expect(check(github, 403, {})).toBeUndefined();
  const headers = {
    "x-ratelimit-remaining": "0",
    "x-ratelimit-reset": String(now / 1000 + 10),
    "retry-after": "2",
  };
  expect(check(github, 200, headers)).toEqual({
    rule: github.rules[1],
    ms: 10000,
  });
  expect(check(slack, 429, { "retry-after": "bad" })).toEqual({
    rule: slack.rules[2],
    ms: 60000,
  });
  expect(
    check(http, 503, { "retry-after": new Date(now + 5000).toUTCString() }),
  ).toEqual({ rule: http.rules[3], ms: 5000 });
  expect(check(http, 503, {})).toBeUndefined();
  expect(retryAfter("-1", now)).toBe(0);
  expect(retryAfter("9999999999999", now)).toBe(30 * 86400000);
});
test("cooldown storage errors cannot replace a received response", async () => {
  const failed = {
    cool: async () => {
      throw Error("driver");
    },
  };
  expect(
    await observe(failed, slack, new Response(null, { status: 429 })),
  ).toBe("unavailable");
});
