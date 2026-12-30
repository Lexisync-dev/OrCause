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
