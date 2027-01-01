import type { Json } from "@workflow/contracts";
import { z } from "zod";
import { type Driver, profile, profileId } from "../core/connector";
import { requestJson, type Transport } from "../core/http";

const snowflake = z.string().regex(/^[1-9][0-9]{15,19}$/);
const schema = z.strictObject({
  id: profileId,
  channels: z.array(snowflake).min(1).max(50),
  allowSend: z.boolean().default(false),
});
const message = z.object({
  id: snowflake,
  channel_id: snowflake,
  content: z.string(),
  timestamp: z.string(),
  author: z.object({ id: snowflake, username: z.string() }),
});
function connection(secret: string) {
  const p = profile(process.env.WORKFLOW_DISCORD_TARGETS, schema, secret);
  z.string()
    .regex(/^[A-Za-z0-9._-]{20,256}$/)
    .parse(p.password);
  return p;
}
export function discordDriver(send: Transport = fetch): Driver {
  return {
    validate: connection,
    async test(secret, signal) {
      await this.run(
        secret,
        "channel",
        { channel: connection(secret).target.channels[0] },
        signal,
      );
    },
    async run(secret, op, input, signal): Promise<Json> {
      const { target, password } = connection(secret);
      const channel = snowflake.parse(input.channel);
      if (!target.channels.includes(channel)) throw Error();
      const call = (suffix: string, body?: object) =>
        requestJson(
          send,
          "https://discord.com/api/v10/channels/" + channel + suffix,
          {
            signal,
            method: body ? "POST" : "GET",
            headers: {
              Authorization: "Bot " + password,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
          },
          password,
        );
      if (op === "channel")
        return z
          .object({
            id: z.literal(channel),
            name: z.string().nullable(),
            type: z.int(),
          })
          .parse(await call(""));
      if (op === "messages") {
        const limit = z
          .int()
          .min(1)
          .max(10)
          .parse(input.limit ?? 10);
        return z
          .array(message)
          .max(limit)
          .parse(await call("/messages?limit=" + limit));
      }
      if (op !== "send" || !target.allowSend) throw Error();
      const content = z.string().min(1).max(2000).parse(input.text);
      return message.parse(
        await call("/messages", { content, allowed_mentions: { parse: [] } }),
      );
    },
  };
}
export const discord = discordDriver();
