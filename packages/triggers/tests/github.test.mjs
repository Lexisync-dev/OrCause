import { expect, test } from "bun:test";
import { validateGithubTrigger } from "@workflow/node-definitions";
import { matchesGithub } from "../src/providers/github-filter";

test("GitHub filters use target branches and separate tags from branches", () => {
  const config = { event: "push", branch: "main", action: "" };
  expect(matchesGithub(config, "push", { ref: "refs/heads/main" })).toBe(true);
  expect(matchesGithub(config, "push", { ref: "refs/tags/main" })).toBe(false);
  const pr = { ...config, event: "pull_request", action: "opened" };
  const payload = {
    action: "opened",
    pull_request: { base: { ref: "main" }, head: { ref: "other" } },
  };
  expect(matchesGithub(pr, "pull_request", payload)).toBe(true);
  expect(
    matchesGithub(pr, "pull_request", { ...payload, action: "closed" }),
  ).toBe(false);
  expect(() =>
    validateGithubTrigger({ ...config, action: "opened" }, true),
  ).toThrow();
  expect(() =>
    validateGithubTrigger({ ...pr, repository: "owner/.." }, true),
  ).toThrow();
});
