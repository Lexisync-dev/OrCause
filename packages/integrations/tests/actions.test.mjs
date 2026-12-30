import { expect, test } from "bun:test";
import { githubAction } from "../src/github/actions";

const item = {
  id: 5,
  number: 7,
  title: "Request",
  html_url: "https://github.com/org/project/issues/7",
  body: "ignored",
};
const config = {
  repository: "org/project",
  title: "Request",
  number: "7",
  value: "Comment",
  page: 1,
};
async function run(operation, response = item, params = {}) {
  const calls = [];
  const result = await githubAction(
    {
      token: "private-token",
      credentialId: "demo",
      transport: async (url, init) => {
        calls.push([
          init.method,
          url.replace("https://api.github.com/repos/org/project", ""),
          JSON.parse(init.body ?? "null"),
        ]);
        return Response.json(response);
      },
    },
    { ...config, ...params, operation },
  );
  expect(JSON.stringify(result)).not.toContain("ignored");
  return { calls, result };
}
test("issue routes, comment receipt and PR filtering", async () => {
  expect((await run("createIssue")).calls).toEqual([
    ["POST", "/issues", { title: "Request", body: "Comment" }],
  ]);
  expect((await run("getIssue")).calls[0][1]).toBe("/issues/7");
  expect((await run("commentIssue")).calls[0][1]).toBe("/issues/7/comments");
  expect(
    (await run("listIssues", [item, { ...item, pull_request: {} }])).result
      .items,
  ).toHaveLength(1);
  await expect(run("getIssue", item, { number: "../" })).rejects.toThrow();
});
test("PR creation pins both branches and comments use the conversation endpoint", async () => {
  expect(
    (await run("createPull", item, { branch: "feature/work", base: "main" }))
      .calls,
  ).toEqual([
    [
      "POST",
      "/pulls",
      { title: "Request", body: "Comment", head: "feature/work", base: "main" },
    ],
  ]);
  expect((await run("getPull")).calls[0][1]).toBe("/pulls/7");
  expect((await run("commentPull")).calls[0][1]).toBe("/issues/7/comments");
  expect((await run("listPulls", [item])).calls[0][1]).toStartWith("/pulls?");
});
test("read repository metadata and encode refs without retaining files or author payloads", async () => {
  const repo = {
    full_name: "org/project",
    default_branch: "main",
    html_url: "https://github.com/org/project",
  };
  const branch = { name: "feature/x", commit: { sha: "abc" } },
    commit = {
      sha: "abc",
      html_url: "url",
      commit: { message: "Title\nignored" },
      files: ["ignored"],
    };
  expect((await run("getRepository", repo)).result.defaultBranch).toBe("main");
  expect(
    (await run("getBranch", branch, { branch: "feature/x" })).calls[0][1],
  ).toBe("/branches/feature%2Fx");
  expect(
    (await run("getCommit", commit, { branch: "main" })).result.subject,
  ).toBe("Title");
  expect(
    (await run("listCommits", [commit], { branch: "feature/x" })).calls[0][1],
  ).toContain("sha=feature%2Fx");
  expect((await run("listBranches", [branch])).result.items[0].sha).toBe("abc");
  await expect(run("getCommit", commit, { branch: ".." })).rejects.toThrow();
});
