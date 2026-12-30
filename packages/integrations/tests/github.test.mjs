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
