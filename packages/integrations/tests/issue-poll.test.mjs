import { expect, test } from "bun:test";
import { pollGithubIssues } from "../src/github/issue-poll";

const issue = {
  number: 4,
  id: 7,
  title: "Review",
  state: "open",
  updated_at: "2025-01-01T00:00:01Z",
  body: "ignore",
  user: { login: "ignored" },
};
const access = { token: "example-token", credentialId: "demo" };
const cursor = "1735689600,1";
test("overlap deduplicates snapshots, skips pull requests and ignores remote pagination targets", async () => {
  const read = (next, rows) =>
    pollGithubIssues(
      {
        ...access,
        transport: async (url, init) => {
          const u = new URL(url);
          expect(u.origin + u.pathname).toBe(
            "https://api.github.com/repos/demo/test/issues",
          );
          expect(u.searchParams.get("page")).toBe(next.split(",")[1]);
          expect(u.searchParams.get("state")).toBe("all");
          expect(init.redirect).toBe("error");
          return Response.json(rows, {
            headers: { link: '<https://other.example/>; rel="next"' },
          });
        },
      },
      "demo/test",
      next,
    );
  const first = await read(cursor, [issue, { ...issue, pull_request: {} }]);
  expect(first.hasMore).toBe(true);
  expect(first.events).toHaveLength(1);
  expect(first.events[0].body.issue).toEqual({
    number: 4,
    id: 7,
    title: "Review",
    state: "open",
    updated_at: issue.updated_at,
  });
  expect(first.cursor).toBe("1735689600,2");
  const second = await read(first.cursor, [
    issue,
    { ...issue, state: "closed" },
    { ...issue, updated_at: "2025-01-01T00:00:10Z" },
  ]);
  expect(second.events[0].id).toBe(first.events[0].id);
  expect(second.events[1].id).not.toBe(first.events[0].id);
  expect(second.cursor).toBe("1735689609,1");
});
test("invalid poll sources, credentials echoed in responses and malformed pages fail closed", async () => {
  const read = (rows, repo = "demo/test", since = cursor) =>
    pollGithubIssues(
      { ...access, transport: async () => Response.json(rows) },
      repo,
      since,
    );
  for (const rows of [
    [{}],
    [{ ...issue, title: access.token }],
    Array(21).fill(issue),
    {},
  ])
    await expect(read(rows)).rejects.toThrow();
  await expect(read([], "../bad")).rejects.toThrow();
  await expect(read([], "demo/test", "bad")).rejects.toThrow();
  expect((await read([])).events).toEqual([]);
});
