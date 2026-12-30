import { expect, test } from "bun:test";
import { slackDelivery } from "../src";

test("send once with a minimal receipt", async () => {
  const body = { channel: "C012345678", text: "Hello" };
  const delivery = slackDelivery(
    (send) => send("fixture"),
    undefined,
    async (url, init) => {
      expect(url).toBe("https://slack.com/api/chat.postMessage");
      expect(JSON.parse(init.body)).toMatchObject({ ...body, mrkdwn: false });
      return Response.json({
        ok: true,
        channel: body.channel,
        message: "ignored",
        ts: "123.456",
      });
    },
  );
  expect(await delivery.request(body)).toEqual({
    status: 200,
    body: { channel: body.channel, ts: "123.456" },
  });
  await expect(delivery.request(body)).rejects.toThrow();
});
