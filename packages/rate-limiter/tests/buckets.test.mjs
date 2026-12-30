import { expect, test } from "bun:test";
import { githubPolicy, httpPolicy, policyFor, slackPolicy } from "../src";

test("scopes isolate accounts and resources while sharing method cooldowns", () => {
  const keys = (p) => p.rules.map((rule) => rule.key);
  const a = slackPolicy("A", "chat.postMessage", "C1");
  const b = slackPolicy("A", "chat.postMessage", "C2");
  expect(keys(a).slice(0, 3)).toEqual(keys(b).slice(0, 3));
  expect(keys(a)[3]).not.toEqual(keys(b)[3]);
  expect(keys(slackPolicy("B", "chat.postMessage", "C1"))[1]).not.toEqual(
    keys(a)[1],
  );
  expect(keys(githubPolicy("A", "read"))[0]).not.toEqual(keys(a)[0]);
  expect(() => slackPolicy("A", "chat.postMessage")).toThrow();
  expect(a.rules[3].window).toEqual({ limit: 1, ms: 1000 });
  expect(
    policyFor(
      { provider: "github", account: "A", operation: "read" },
      { provider: { limit: 3, ms: 500 } },
    ).rules[0].window.limit,
  ).toBe(3);
});
test("HTTP budgets match approved method, URL and credential", () => {
  const target = {
    url: "https://example.org/private",
    method: "GET",
    requestsPerMinute: 5,
  };
  const rule = httpPolicy(target).rules[3];
  expect(httpPolicy({ ...target, credentialId: "" })).toEqual(
    httpPolicy(target),
  );
  expect(rule.window.limit).toBe(5);
  for (const patch of [
    { url: "https://example.org/other" },
    { credentialId: "cred" },
    { method: "POST" },
  ])
    expect(httpPolicy({ ...target, ...patch }).rules[3].key).not.toBe(rule.key);
  expect(JSON.stringify(httpPolicy(target))).not.toContain("private");
});
