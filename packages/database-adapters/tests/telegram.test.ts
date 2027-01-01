import { expect, test } from "bun:test";
import { telegramDriver } from "../src/telegram/client";

test("Telegram bot profiles preserve token delimiters, restrict chats and project responses", async () => {
  const previous = process.env.WORKFLOW_TELEGRAM_TARGETS;
  const chat = "-1001234567890",
    secret = "alerts:123456:synthetic_token_for_tests";
  const config = (allowSend: boolean) => {
    process.env.WORKFLOW_TELEGRAM_TARGETS = JSON.stringify([
      { id: "alerts", chats: [chat], allowSend },
    ]);
  };
  config(false);
  const calls: string[] = [];
  const driver = telegramDriver(async (url, init) => {
    const method = url.split("/").pop() ?? "";
    calls.push(method);
    expect(url.startsWith("https://api.telegram.org/bot123456:")).toBe(true);
    const room = {
      id: Number(chat),
      type: "group",
      title: "Orders",
      private_data: "unused",
    };
    if (method === "sendMessage")
      expect(JSON.parse(String(init.body))).toEqual({
        chat_id: Number(chat),
        text: "ok",
        link_preview_options: { is_disabled: true },
      });
    return Response.json({
      ok: true,
      result:
        method === "getMe"
          ? { id: 123456, is_bot: true, username: "test", first_name: "demo" }
          : method === "getChat"
            ? room
            : { chat: room, date: 123, message_id: 42 },
    });
  });
  const signal = AbortSignal.timeout(2000);
  const run = (op: string, id = chat) =>
    driver.run(secret, op, { chat: id, text: "ok" }, signal);
  try {
    await driver.test(secret, signal);
    await expect(run("send")).rejects.toThrow();
    await expect(run("chat", "1")).rejects.toThrow();
    expect(await run("chat")).toEqual({
      id: Number(chat),
      type: "group",
      title: "Orders",
    });
    config(true);
    expect(await run("send")).toEqual({
      message_id: 42,
      date: 123,
      chat: { id: Number(chat) },
    });
    expect(calls).toEqual(["getMe", "getChat", "sendMessage"]);
    const broken = telegramDriver(async (url) => {
      throw Error(url);
    });
    await expect(broken.test(secret, signal)).rejects.toThrow(
      "Provider request failed.",
    );
  } finally {
    if (previous === undefined) delete process.env.WORKFLOW_TELEGRAM_TARGETS;
    else process.env.WORKFLOW_TELEGRAM_TARGETS = previous;
  }
});
