import type { Json } from "@workflow/contracts";
import { z } from "zod";
import { type Driver, profile, profileId } from "../core/connector";
import { requestJson, type Transport } from "../core/http";

const chat = z
  .string()
  .regex(/^-?[1-9][0-9]{0,15}$/)
  .refine((v) => Number.isSafeInteger(Number(v)));
const schema = z.strictObject({
  id: profileId,
  chats: z.array(chat).min(1).max(50),
  allowPolling: z.boolean().default(false),
  allowSend: z.boolean().default(false),
});
export function telegramProfile(secret: string) {
  const p = profile(process.env.WORKFLOW_TELEGRAM_TARGETS, schema, secret);
  z.string()
    .regex(/^[1-9][0-9]{4,15}:[A-Za-z0-9_-]{20,128}$/)
    .parse(p.password);
  return p;
}
export async function botApi(
  send: Transport,
  token: string,
  signal: AbortSignal,
  method: "getMe" | "getChat" | "sendMessage" | "getWebhookInfo" | "getUpdates",
  body: object = {},
) {
  const response = await requestJson(
    send,
    "https://api.telegram.org/bot" + token + "/" + method,
    {
      signal,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    token,
  );
  return z.object({ ok: z.literal(true), result: z.unknown() }).parse(response)
    .result;
}
export function telegramDriver(send: Transport = fetch): Driver {
  return {
    validate: telegramProfile,
    async test(secret, signal) {
      await this.run(secret, "me", {}, signal);
    },
    async run(secret, op, input, signal): Promise<Json> {
      const { target, password } = telegramProfile(secret);
      if (op === "me")
        return z
          .object({
            id: z.int(),
            is_bot: z.literal(true),
            username: z.string(),
            first_name: z.string(),
          })
          .parse(await botApi(send, password, signal, "getMe"));
      const id = chat.parse(input.chat);
      if (!target.chats.includes(id)) throw Error();
      const chat_id = Number(id);
      if (op === "chat")
        return z
          .object({
            id: z.literal(chat_id),
            type: z.string(),
            title: z.string().optional(),
            username: z.string().optional(),
          })
          .parse(
            await botApi(send, password, signal, "getChat", { chat_id }),
          ) as Json;
      if (op !== "send" || !target.allowSend) throw Error();
      const text = z.string().min(1).max(4096).parse(input.text);
      return z
        .object({
          message_id: z.int(),
          date: z.int(),
          chat: z.object({ id: z.literal(chat_id) }),
        })
        .parse(
          await botApi(send, password, signal, "sendMessage", {
            chat_id,
            text,
            link_preview_options: { is_disabled: true },
          }),
        );
    },
  };
}
export const telegram = telegramDriver();
