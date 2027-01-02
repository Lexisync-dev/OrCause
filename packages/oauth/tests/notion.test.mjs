import { expect, test } from "bun:test";
import {
  beginAuthorization,
  configuration,
  exchange,
  finishAuthorization,
  identifyAccount,
  refresh,
} from "../src";

const env = {
  OAUTH_WEB_ORIGIN: "https://work.example",
  OAUTH_NOTION_CLIENT_ID: "demo",
  OAUTH_NOTION_CLIENT_SECRET: "private",
  OAUTH_NOTION_TARGET: "notes",
};
const provider = configuration("notion", env);
const fixture = {
  workspace_id: "11111111-1111-4111-8111-111111111111",
  bot_id: "22222222-2222-4222-8222-222222222222",
  access_token: "ntn_synthetic_fixture_only",
  refresh_token: "refresh-one",
  token_type: "bearer",
  expires_in: 30,
};
const transport =
  (changes = {}) =>
  async () =>
    Response.json({ ...fixture, ...changes });
test("Notion authorization binds local policy without sending it to Notion", async () => {
  expect(() =>
    configuration("notion", { ...env, OAUTH_NOTION_TARGET: "" }),
  ).toThrow();
  const binding = "a".repeat(43);
  const { digest, url } = beginAuthorization(provider, binding);
  const query = new URL(url).searchParams;
  expect([...query.keys()].sort()).toEqual([
    "client_id",
    "owner",
    "redirect_uri",
    "response_type",
    "state",
  ]);
  const consume = async (value) => (value === digest ? true : undefined);
  const finish = (p) =>
    finishAuthorization(p, query.get("state"), binding, "code", consume);
  expect((await finish(provider)).fields.grant_type).toBe("authorization_code");
  await expect(
    finish(configuration("notion", { ...env, OAUTH_NOTION_TARGET: "other" })),
  ).rejects.toThrow();
});
test("Notion verifies the bot and workspace and rejects replacement identities or reused refresh tokens", async () => {
  const tokens = await exchange(provider, {}, undefined, transport());
  const me = async () =>
    Response.json({
      object: "user",
      type: "bot",
      id: fixture.bot_id,
      bot: { workspace_id: fixture.workspace_id, workspace_name: null },
    });
  expect((await identifyAccount("notion", tokens, me)).subject).toBe(
    tokens.notionSubject,
  );
  await expect(
    identifyAccount("notion", { ...tokens, notionSubject: "wrong" }, me),
  ).rejects.toThrow();
  await expect(refresh(provider, tokens, transport())).rejects.toThrow();
  await expect(
    refresh(
      provider,
      tokens,
      transport({ bot_id: fixture.workspace_id, refresh_token: "refresh-two" }),
    ),
  ).rejects.toThrow();
  await expect(
    exchange(provider, {}, undefined, transport({ workspace_id: null })),
  ).rejects.toThrow();
  const next = await refresh(provider, tokens, async (url, init) => {
    expect(url).toBe("https://api.notion.com/v1/oauth/token");
    expect(JSON.parse(init.body)).toEqual({
      grant_type: "refresh_token",
      refresh_token: "refresh-one",
    });
    return Response.json({
      ...fixture,
      refresh_token: "refresh-two",
      expires_in: undefined,
    });
  });
  expect(next.refresh).toBe("refresh-two");
  expect(next.expiresAt).toBeNull();
  expect(next.scopes).toEqual(["target:notes"]);
});
