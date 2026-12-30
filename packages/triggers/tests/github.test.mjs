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

import { randomUUID } from "node:crypto";
import { githubEvent } from "../src/providers/github-event";

test("GitHub normalizes all supported events without persisting provider metadata", () => {
  const repository = "example/demo",
    deliveryId = randomUUID();
  for (const [event, extra] of Object.entries({
    push: { ref: "refs/heads/main", after: "abc" },
    create: { ref: "v1", ref_type: "tag" },
    pull_request: {
      pull_request: { base: { ref: "main" }, head: { ref: "feat" } },
    },
    issue_comment: { issue: { number: 1 }, comment: { body: "Great" } },
    issues: { issue: { number: 1 } },
    release: { release: { tag_name: "v1" } },
    star: { starred_at: null },
    fork: { forkee: { full_name: "demo/fork" } },
    workflow_run: { workflow_run: { head_branch: "main" } },
  })) {
    const raw = Buffer.from(
      JSON.stringify({
        ...extra,
        repository: { full_name: repository },
        sender: { login: "demo" },
        hook: { secret: "discard" },
      }),
    );
    const result = githubEvent(
      { event, repository },
      { raw, event, deliveryId },
    );
    expect(result.body.sender.login).toBe("demo");
    expect(result.body.hook).toBeUndefined();
    expect(() =>
      githubEvent(
        { event, repository: "other/demo" },
        { raw, event, deliveryId },
      ),
    ).toThrow();
  }
});
