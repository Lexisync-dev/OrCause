import { expect, test } from "bun:test";
import { reconcileGithubHook } from "../src/github/hooks";

test("reconcile only the owned callback and recover a lost POST response", async () => {
  const hook = {
    repository: "owner/demo",
    event: "push",
    url: "https://example.org/webhooks/github/demo",
    secret: "synthetic",
    remoteId: null,
    remove: false,
  };
  const hooks = [
    { name: "web", id: 1, config: { url: "https://unrelated.example" } },
  ];
  const writes = [];
  const access = {
    token: "example-token",
    credentialId: "fixture",
    transport: async (url, init) => {
      expect(init.redirect).toBe("error");
      expect(
        url.startsWith("https://api.github.com/repos/owner/demo/hooks"),
      ).toBe(true);
      if (init.method === "GET") return Response.json(hooks);
      writes.push(init.method);
      if (init.method === "POST") {
        hooks.push({ ...JSON.parse(init.body), id: 42 });
        throw Error("timeout");
      }
      expect(url.endsWith("/42")).toBe(true);
      return init.method === "DELETE"
        ? new Response(null, { status: 204 })
        : Response.json(hooks[1]);
    },
  };
  await expect(reconcileGithubHook(access, hook)).rejects.toThrow();
  expect(await reconcileGithubHook(access, hook)).toBe("42");
  hook.remoteId = "42";
  expect(await reconcileGithubHook(access, hook)).toBe("42");
  await expect(
    reconcileGithubHook(access, { ...hook, remoteId: "12", remove: true }),
  ).rejects.toThrow();
  expect(
    await reconcileGithubHook(access, { ...hook, remove: true }),
  ).toBeNull();
  expect(writes).toEqual(["POST", "PATCH", "DELETE"]);
});
