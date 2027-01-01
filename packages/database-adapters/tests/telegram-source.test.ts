import { expect, test } from "bun:test";
import { telegramSource } from "../src/telegram/source";

test("Telegram confirms the last committed page, filters unrelated updates and rejects webhook conflicts", async () => {
  const prev = process.env.WORKFLOW_TELEGRAM_TARGETS;
  const secret = "alerts:123456:synthetic_token_for_tests";
  const t = { id: "alerts", chats: ["-42"], allowPolling: true };
  process.env.WORKFLOW_TELEGRAM_TARGETS = JSON.stringify([t]);
  let webhook = true;
  const offsets: number[] = [];
  const read = (cursor: string | null, key = "-42") =>
    telegramSource(
      secret,
      {
        config: { key, event: "message" },
        cursor,
        signal: AbortSignal.timeout(2000),
        subscriptionId: "test",
      },
      async (url, init) => {
        const reply = (result: unknown) => Response.json({ ok: true, result });
        if (url.endsWith("/getWebhookInfo"))
          return reply({ url: webhook ? "https://example.invalid" : "" });
        if (url.endsWith("/getChat")) return reply({ id: -42 });
        const { offset } = JSON.parse(String(init.body));
        offsets.push(offset);
        const message = {
          chat: { id: -42 },
          message_id: 7,
          date: 1,
          text: "ok",
        };
        return reply(
          offset === 0
            ? [
                { update_id: 2, message },
                { update_id: 3, message: { ...message, chat: { id: 4 } } },
                { update_id: 4 },
              ]
            : [],
        );
      },
    );
  try {
    await expect(read(null)).rejects.toThrow();
    webhook = false;
    const start = await read(null);
    expect(offsets).toEqual([]);
    const batch = await read(start.cursor);
    expect(batch.events).toMatchObject([
      { type: "message", body: { text: "ok", chatId: "-42" } },
    ]);
    expect(await read(start.cursor)).toEqual(batch);
    expect((await read(batch.cursor)).events).toEqual([]);
    await expect(read("other")).rejects.toThrow();
    await expect(read(null, "5")).rejects.toThrow();
    expect(offsets).toEqual([0, 0, 5]);
  } finally {
    if (prev === undefined) delete process.env.WORKFLOW_TELEGRAM_TARGETS;
    else process.env.WORKFLOW_TELEGRAM_TARGETS = prev;
  }
});
