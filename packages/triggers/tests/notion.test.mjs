import { expect, test } from "bun:test";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { verifyNotion } from "../src/providers/notion-events";

test("Notion binds raw bytes and the full installation", () => {
  const token = randomBytes(32).toString("hex");
  const input = {
    workspace_id: randomUUID(),
    subscription_id: randomUUID(),
    integration_id: randomUUID(),
  };
  const env = {
    NOTION_WEBHOOK_WORKSPACE_ID: input.workspace_id,
    NOTION_WEBHOOK_SUBSCRIPTION_ID: input.subscription_id,
    NOTION_WEBHOOK_INTEGRATION_ID: input.integration_id,
    NOTION_WEBHOOK_VERIFICATION_TOKEN: token,
  };
  const saved = Object.keys(env).map((k) => [k, process.env[k]]);
  try {
    Object.assign(process.env, env);
    const sign = (raw) =>
      `sha256=${createHmac("sha256", token).update(raw).digest("hex")}`;
    const raw = Buffer.from(JSON.stringify(input));
    expect(verifyNotion(raw, sign(raw)).input).toEqual(input);
    for (const key of Object.keys(input)) {
      const other = Buffer.from(
        JSON.stringify({ ...input, [key]: randomUUID() }),
      );
      expect(() => verifyNotion(other, sign(other))).toThrow();
    }
    expect(() =>
      verifyNotion(Buffer.concat([raw, Buffer.from(" ")]), sign(raw)),
    ).toThrow();
    expect(() => verifyNotion(raw, "")).toThrow();
    expect(() => verifyNotion(Buffer.alloc(65537), "")).toThrow();
  } finally {
    for (const [k, v] of saved)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  }
});

import { matchesPage, notionEvent } from "../src/providers/notion-events";

test("page events discard authors, content and changing retry metadata", () => {
  const page = randomUUID();
  const input = {
    type: "page.undeleted",
    entity: { type: "page", id: page },
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    authors: [{}],
    data: { private: true },
  };
  const event = notionEvent(input);
  expect(event.body).toEqual({
    pageId: page.replaceAll("-", ""),
    timestamp: input.timestamp,
  });
  expect(notionEvent({ ...input, attempt_number: 2 })).toEqual(event);
  expect(matchesPage(page, event.body.pageId)).toBe(true);
  expect(matchesPage("", event.body.pageId)).toBe(true);
  expect(matchesPage(randomUUID(), event.body.pageId)).toBe(false);
  expect(notionEvent({ ...input, type: "comment.created" })).toBeNull();
  expect(() =>
    notionEvent({ ...input, entity: { type: "database", id: page } }),
  ).toThrow();
});
