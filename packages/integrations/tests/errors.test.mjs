import { expect, test } from "bun:test";
import { slackDelivery } from "../src";

test("only canonical provider errors survive the vault callback", async () => {
  for (const [error, code] of [
    ["invalid_auth", "SLACK_AUTH"],
    ["not_in_channel", "SLACK_CHANNEL"],
    ["missing_scope", "SLACK_SCOPE"],
    ["private provider detail", "SLACK_FAILED"],
  ]) {
    const client = slackDelivery(
      async (send) => {
        try {
          await send("fixture");
        } catch {
          throw Error("masked by resolver");
        }
      },
      undefined,
      async () => Response.json({ ok: false, error }),
    );
    await expect(
      client.request({ text: "hello", channel: "C12345678" }),
    ).rejects.toMatchObject({ code });
  }
});
