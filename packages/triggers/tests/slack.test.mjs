import { expect, test } from "bun:test";
import { createHmac, randomBytes } from "node:crypto";
import { slackEnvelope } from "../src/providers/slack-events";

test("Slack binds exact bytes, time, team and application before challenge or delivery", () => {
  const env = {
    SLACK_EVENTS_APP_ID: "A012345678",
    SLACK_EVENTS_TEAM_ID: "T012345678",
    SLACK_SIGNING_SECRET: randomBytes(16).toString("hex"),
  };
  const saved = Object.keys(env).map((k) => [k, process.env[k]]);
  try {
    Object.assign(process.env, env);
    function sign(input, timestamp = String(Math.floor(Date.now() / 1000))) {
      const raw = Buffer.from(JSON.stringify(input));
      return {
        raw,
        timestamp,
        signature: `v0=${createHmac("sha256", env.SLACK_SIGNING_SECRET).update(`v0:${timestamp}:`).update(raw).digest("hex")}`,
      };
    }
    const event = {
      type: "event_callback",
      team_id: env.SLACK_EVENTS_TEAM_ID,
      api_app_id: env.SLACK_EVENTS_APP_ID,
    };
    expect(slackEnvelope(sign(event))).toEqual(event);
    expect(
      slackEnvelope(sign({ type: "url_verification", challenge: "sample" })),
    ).toBe("sample");
    for (const invalid of [
      sign(event, "1000000000"),
      { ...sign(event), raw: Buffer.from("{}") },
      sign({ ...event, api_app_id: "other" }),
      sign({ ...event, team_id: "other" }),
      sign({ ...event, is_ext_shared_channel: true }),
    ])
      expect(() => slackEnvelope(invalid)).toThrow();
  } finally {
    for (const [k, v] of saved)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  }
});

import { slackEvent } from "../src/providers/slack-events";

test("Slack normalizes allowlisted fields and prevents message loops", () => {
  const event = {
    type: "message",
    user: "U123",
    text: "hello",
    ts: "1.2",
    channel: "C012345678",
  };
  const parse = (e) =>
    slackEvent({ event: e, team_id: "T1", event_id: "Ev1", token: "ignored" });
  expect(parse(event).body).toEqual({
    user: "U123",
    text: "hello",
    ts: "1.2",
    channel: event.channel,
    team: "T1",
  });
  for (const patch of [
    { bot_id: "B1" },
    { subtype: "message_changed" },
    { channel_type: "im" },
    { type: "file_shared" },
  ])
    expect(parse({ ...event, ...patch })).toBeNull();
  expect(parse({ ...event, type: "app_mention" }).type).toBe("app_mention");
  expect(
    parse({
      type: "channel_created",
      channel: { id: event.channel, name: "demo", creator: event.user },
    }).body.name,
  ).toBe("demo");
  for (const type of ["reaction_added", "reaction_removed"])
    expect(
      parse({
        type,
        user: event.user,
        item: { type: "message", channel: event.channel, ts: "1.2" },
        reaction: "eyes",
      }).body.reaction,
    ).toBe("eyes");
});
