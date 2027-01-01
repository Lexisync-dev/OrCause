import { z } from "zod";
import type { Transport } from "../core/http";
import { type SourceBatch, SourceLost, type SourceQuery } from "../core/source";
import { botApi, telegramProfile } from "./client";

const updates = z
  .array(
    z.object({
      update_id: z.int().nonnegative(),
      message: z
        .object({
          message_id: z.int(),
          date: z.int(),
          chat: z.object({ id: z.int() }),
          text: z.string().optional(),
          caption: z.string().optional(),
        })
        .optional(),
    }),
  )
  .max(20);

export async function telegramSource(
  secret: string,
  q: SourceQuery,
  send: Transport = fetch,
): Promise<SourceBatch> {
  const { target, password } = telegramProfile(secret);
  const chat = q.config.key;
  if (
    !target.allowPolling ||
    !target.chats.includes(chat) ||
    q.config.event !== "message"
  )
    throw Error();
  const bot = password.split(":")[0];
  const prefix = bot + ":" + chat + ":";
  if (q.cursor === null) {
    const info = await botApi(send, password, q.signal, "getWebhookInfo");
    z.object({ url: z.literal("") }).parse(info);
    const room = await botApi(send, password, q.signal, "getChat", {
      chat_id: Number(chat),
    });
    z.object({ id: z.literal(Number(chat)) }).parse(room);
    return { cursor: prefix + "0", events: [] };
  }
  const raw = q.cursor.slice(prefix.length);
  if (
    !q.cursor.startsWith(prefix) ||
    !/^\d+$/.test(raw) ||
    !Number.isSafeInteger(Number(raw))
  )
    throw new SourceLost();
  // Confirm only the previously committed batch. Reset after an empty poll
  // because Telegram can randomize the next update ID after a week of inactivity.
  const page = updates.parse(
    await botApi(send, password, q.signal, "getUpdates", {
      offset: Number(raw),
      limit: 20,
      timeout: 1,
      allowed_updates: ["message"],
    }),
  );
  let next = 0;
  const events: SourceBatch["events"] = [];
  for (const { update_id, message } of page) {
    if (update_id < Math.max(next, Number(raw))) throw Error();
    next = update_id + 1;
    if (!message || String(message.chat.id) !== chat) continue;
    events.push({
      type: "message",
      id: bot + ":" + update_id,
      body: {
        chatId: chat,
        messageId: message.message_id,
        updateId: update_id,
        date: message.date,
        text: message.text ?? message.caption ?? null,
      },
    });
  }
  return { events, cursor: prefix + next, hasMore: page.length === 20 };
}
