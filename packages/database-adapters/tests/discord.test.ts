import { expect, test } from "bun:test";
import { requestJson } from "../src/core/http";
import { discordDriver } from "../src/discord/client";

test("Discord scopes channels, suppresses mentions and projects messages", async () => {
  const prev = process.env.WORKFLOW_DISCORD_TARGETS;
  const channel = "123456789012345678",
    token = "synthetic-bot-fixture",
    secret = "bot:" + token;
  const configure = (allowSend: boolean) => {
    process.env.WORKFLOW_DISCORD_TARGETS = JSON.stringify([
      { id: "bot", channels: [channel], allowSend },
    ]);
  };
  configure(false);
  let count = 0;
  const driver = discordDriver(async (url, init) => {
    count++;
    expect(init.redirect).toBe("error");
    expect(
      new Headers(init.headers).get("Authorization") === "Bot " + token,
    ).toBe(true);
    const item = {
      id: channel,
      channel_id: channel,
      content: "ok",
      timestamp: "now",
      author: { id: channel, username: "name", extra: true },
    };
    if (init.method === "POST") {
      expect(JSON.parse(String(init.body))).toEqual({
        content: "@everyone",
        allowed_mentions: { parse: [] },
      });
      return Response.json(item);
    }
    return Response.json(
      url.includes("/messages")
        ? [item]
        : { id: channel, type: 0, name: "orders" },
    );
  });
  const signal = AbortSignal.timeout(1000);
  const run = (op: string, id = channel) =>
    driver.run(secret, op, { channel: id, text: "@everyone" }, signal);
  try {
    await expect(run("send")).rejects.toThrow();
    await expect(run("channel", "987654321012345678")).rejects.toThrow();
    expect(count).toBe(0);
    await driver.test(secret, signal);
    configure(true);
    expect(await run("messages")).toHaveLength(1);
    expect(await run("send")).toMatchObject({ content: "ok" });
    expect(count).toBe(3);
  } finally {
    if (prev === undefined) delete process.env.WORKFLOW_DISCORD_TARGETS;
    else process.env.WORKFLOW_DISCORD_TARGETS = prev;
  }
});
test("HTTP transport fails closed on token echoes, oversized content and provider errors", async () => {
  for (const response of [
    Response.json({ token: "sample-token" }),
    Response.json("a".repeat(512001)),
    new Response("sensitive", { status: 429 }),
  ]) {
    await expect(
      requestJson(
        async () => response,
        "https://example.invalid",
        {},
        "sample-token",
      ),
    ).rejects.toThrow("Provider request failed.");
  }
});
