import "reflect-metadata";
import { expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { CredentialVault } from "@workflow/credentials";
import { databaseOptions, WorkspaceEntity } from "@workflow/database";
import { DataSource } from "typeorm";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("Microsoft account rotation, replay and reconnect identity", async () => {
  const db = await new DataSource(databaseOptions()).initialize();
  const env = {
    OAUTH_WEB_ORIGIN: "https://example.org",
    OAUTH_MICROSOFT_CLIENT_ID: "example",
    OAUTH_MICROSOFT_CLIENT_SECRET: "test-client-private",
    OAUTH_MICROSOFT_REDIRECT_URI: "",
  };
  const saved = Object.keys(env).map((k) => [k, process.env[k]] as const);
  const original = globalThis.fetch;
  try {
    Object.assign(process.env, env);
    const workspace = await db.manager.save(WorkspaceEntity, { name: "test" });
    const vault = new CredentialVault(
      db,
      workspace.id,
      `test:${randomBytes(32).toString("hex")}`,
    );
    let subject = crypto.randomUUID();
    let renewals = 0;
    globalThis.fetch = Object.assign(
      async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        const url = new URL(String(input));
        if (url.hostname === "graph.microsoft.com")
          return Response.json({
            id: subject,
            userPrincipalName: "demo@example.org",
          });
        if (url.hostname !== "login.microsoftonline.com")
          throw Error("Unexpected target");
        const refresh = new URLSearchParams(String(init?.body)).has(
          "refresh_token",
        );
        if (refresh) renewals++;
        return Response.json({
          access_token: "A".repeat(3200),
          refresh_token: "B".repeat(1400),
          token_type: "Bearer",
          scope: "User.Read",
          expires_in: refresh ? 3600 : 10,
        });
      },
      original,
    );
    const args = { binding: "a".repeat(43), provider: "microsoft" };
    async function begin(reconnect?: {
      credentialId: string;
      revision: number;
    }) {
      const { url } = await vault.startOAuth({
        ...args,
        origin: env.OAUTH_WEB_ORIGIN,
        reconnect,
      });
      return {
        ...args,
        state: new URL(url).searchParams.get("state"),
        code: "test",
      };
    }
    const callback = await begin();
    const { id } = await vault.finishOAuth(callback);
    await expect(vault.finishOAuth(callback)).rejects.toThrow();
    expect((await vault.checkOAuth(id, 1)).status).toBe("connected");
    expect(renewals).toBe(1);
    expect(JSON.stringify(await vault.list())).not.toContain("A".repeat(100));
    subject = crypto.randomUUID();
    await expect(
      vault.finishOAuth(await begin({ credentialId: id, revision: 1 })),
    ).rejects.toThrow();
    expect((await vault.checkOAuth(id, 1)).status).toBe("reconnect");
  } finally {
    globalThis.fetch = original;
    for (const [k, v] of saved)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    await db.destroy();
  }
}, 20000);
