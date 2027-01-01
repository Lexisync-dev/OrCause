import { expect, test } from "bun:test";
import { configuration, exchange, identifyAccount, refresh } from "../src";

const provider = configuration("slack", {
  OAUTH_WEB_ORIGIN: "https://work.example",
  OAUTH_SLACK_CLIENT_ID: "demo",
  OAUTH_SLACK_CLIENT_SECRET: "private",
});
const grant = {
  ok: true,
  access_token: "bot-fixture",
  token_type: "bot",
  scope: "chat:write,channels:read",
  expires_in: 30,
  refresh_token: "initial",
  authed_user: { access_token: "ignored" },
};
test("Slack binds only the installed bot and rotates tokens with server authentication", async () => {
  let headers, body;
  const tokens = await exchange(
    provider,
    { code: "test" },
    undefined,
    async (_, init) => {
      headers = init.headers;
      body = init.body;
      return Response.json(grant);
    },
  );
  expect(headers.Authorization).toBe(
    `Basic ${Buffer.from("demo:private").toString("base64")}`,
  );
  expect(body).toBe("code=test");
  expect(JSON.stringify(tokens)).not.toContain("ignored");
  const identity = await identifyAccount("slack", tokens, async () =>
    Response.json({
      ok: true,
      team_id: "T123",
      bot_id: "B23",
      team: "Example",
    }),
  );
  expect(identity).toEqual({ subject: "T123:B23", account: "Example" });
  const next = await refresh(provider, tokens, async (_, init) => {
    body = init.body;
    return Response.json({
      ...grant,
      access_token: "new-token",
      refresh_token: "replacement",
      expires_in: 43200,
    });
  });
  expect(new URLSearchParams(body).get("refresh_token")).toBe("initial");
  expect(next.refresh).toBe("replacement");
});
test("Slack rejects user grants and missing bot identities", async () => {
  await expect(
    exchange(provider, {}, undefined, async () =>
      Response.json({ ...grant, scope: "channels:read" }),
    ),
  ).rejects.toThrow();
  await expect(
    exchange(provider, {}, undefined, async () =>
      Response.json({ ...grant, token_type: "user" }),
    ),
  ).rejects.toThrow();
  await expect(
    identifyAccount("slack", { access: "example" }, async () =>
      Response.json({ ok: true, team_id: "T123", team: "Example" }),
    ),
  ).rejects.toThrow();
});

test("Slack rotation requires a new refresh token and stable permissions", async () => {
  const tokens = await exchange(provider, {}, undefined, async () =>
    Response.json(grant),
  );
  for (const change of [
    { refresh_token: undefined },
    { refresh_token: grant.refresh_token },
    { refresh_token: "new", scope: "chat:write" },
  ]) {
    await expect(
      refresh(provider, tokens, async () =>
        Response.json({ ...grant, ...change }),
      ),
    ).rejects.toThrow();
  }
});
