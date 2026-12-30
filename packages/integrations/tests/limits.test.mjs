import { expect, test } from "bun:test";
import { slackClient } from "../src";
import { createSlackLimits } from "../src/slack/limits";

test("limit per channel, honor method cooldown, never replay a post", async () => {
  let time = 0,
    calls = 0;
  const wrap = createSlackLimits(() => time);
  const client = slackClient(
    "fixture",
    wrap("id", async () => {
      calls++;
      return calls === 2
        ? new Response(null, { status: 429, headers: { "retry-after": "3" } })
        : Response.json({ ok: true });
    }),
  );
  const send = (channel) => client("chat.postMessage", { channel });
  await send("one");
  await expect(send("one")).rejects.toMatchObject({ code: "SLACK_RATE_LIMIT" });
  await expect(send("two")).rejects.toThrow();
  time = 2900;
  await expect(send("three")).rejects.toThrow();
  expect(calls).toBe(2);
  time = 3000;
  await send("one");
  expect(calls).toBe(3);
});
test("only short throttled reads get one retry", async () => {
  let time = 0,
    calls = 0;
  const wrap = createSlackLimits(
    () => time,
    async (ms) => {
      time += ms;
    },
  );
  const call = slackClient(
    "fixture",
    wrap("id", async () => {
      calls++;
      return new Response(null, {
        status: 429,
        headers: { "retry-after": "2" },
      });
    }),
  );
  await expect(call("auth.test")).rejects.toThrow();
  expect(time).toBe(2000);
  expect(calls).toBe(2);
});
