import { expect, test } from "bun:test";
import { configuration, exchange, identifyAccount } from "../src";

test("GitHub confidential exchange and account binding expose only stable ID and login", async () => {
  const provider = configuration("github", {
    OAUTH_GITHUB_CLIENT_ID: "demo",
    OAUTH_GITHUB_CLIENT_SECRET: "private",
    OAUTH_WEB_ORIGIN: "https://work.example",
  });
  let form;
  const tokens = await exchange(
    provider,
    { code: "test", code_verifier: "verifier" },
    undefined,
    async (_, init) => {
      form = new URLSearchParams(init.body);
      return Response.json({
        access_token: "fixture",
        token_type: "bearer",
        scope: "public_repo",
      });
    },
  );
  expect(form.get("client_secret")).toBe("private");
  expect(form.get("code_verifier")).toBe("verifier");
  expect(
    await identifyAccount("github", tokens, async () =>
      Response.json({ login: "example", id: 21, email: "hidden" }),
    ),
  ).toEqual({ account: "example", subject: "21" });
  await expect(
    identifyAccount("github", tokens, async () =>
      Response.json({ login: "missing" }),
    ),
  ).rejects.toThrow();
});
