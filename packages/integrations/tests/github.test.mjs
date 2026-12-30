import { expect, test } from "bun:test";
import { checkGitHub } from "../src";

test("identity check sends the token only to GitHub and returns only login", async () => {
  const access = {
    credentialId: "fixture",
    token: "synthetic-token",
    transport: async (url, init) => {
      expect(url).toBe("https://api.github.com/user");
      expect(init.redirect).toBe("error");
      expect(init.headers.Authorization).toBe("Bearer synthetic-token");
      return Response.json({ login: "demo", email: "redacted" });
    },
  };
  expect(await checkGitHub(access)).toEqual({ login: "demo" });
  await expect(
    checkGitHub({ ...access, transport: async () => Response.json({}) }),
  ).rejects.toThrow();
});

import { listGitHub } from "../src";

test("discovery projects names and ignores provider URLs", async () => {
  const access = {
    token: "synthetic-token",
    credentialId: "demo",
    transport: async (url) =>
      Response.json(
        url.includes("/branches")
          ? [{ name: "feature/test" }]
          : [{ full_name: "org/project", private: true }],
        { headers: { link: '<https://invalid.test>; rel="next"' } },
      ),
  };
  expect(await listGitHub(access, "", 1)).toEqual({
    items: ["org/project"],
    next: 2,
  });
  expect((await listGitHub(access, "org/project", 2)).items).toEqual([
    "feature/test",
  ]);
  await expect(listGitHub(access, "../x", 1)).rejects.toThrow();
});

import { githubLimits, nextPage } from "../src/github/limits";

test("respect reset headers, isolate credentials, bound pages and never repeat failed requests", async () => {
  let time = 1000;
  const gate = githubLimits(() => time);
  gate.observe(
    "a",
    new Response(null, {
      headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "3" },
    }),
  );
  expect(() => gate.check("a")).toThrow();
  gate.check("b");
  time = 3000;
  gate.check("a");
  expect(() =>
    gate.observe(
      "a",
      new Response(null, { status: 403, headers: { "retry-after": "5" } }),
    ),
  ).toThrow();
  time = 7999;
  expect(() => gate.check("a")).toThrow();
  time = 8000;
  gate.check("a");
  expect(nextPage(new Headers({ link: '<url>; rel="next"' }), 1000)).toBeNull();
  for (const [status, code] of [
    [401, "AUTH"],
    [403, "SCOPE"],
    [404, "NOT_FOUND"],
    [422, "INVALID"],
    [429, "RATE_LIMIT"],
    [500, "FAILED"],
  ]) {
    let calls = 0;
    await expect(
      checkGitHub({
        credentialId: String(status),
        token: "secret",
        transport: async () => {
          calls++;
          return new Response("secret", { status });
        },
      }),
    ).rejects.toMatchObject({ code: `GITHUB_${code}` });
    expect(calls).toBe(1);
  }
});
