import { expect, test } from "bun:test";
import {
  PostgresDiscoverySchema,
  WebhookActionSchema,
} from "@workflow/contracts";
import { initialConfig, validateNode } from "@workflow/node-definitions";
import { pollRetryMs } from "../src/providers/polling";
import { pollPostgres } from "../src/providers/postgres-poll";

const credentialId = crypto.randomUUID();
const ctx = {
  credentialId,
  event: "insert",
  cursor: null,
  postgres: {
    credentialId,
    schema: "public",
    table: "orders",
    event: "insert",
    key: "id",
    interval: "60",
    start: "latest",
  },
};
const page = {
  origin: "orders",
  baseline: false,
  records: [{ position: ["8"], row: { id: 8 } }],
  hasMore: false,
};
const vault = { pollPostgres: async () => page };
test("initial watermark does not emit and empty pages preserve progress", async () => {
  const first = await pollPostgres(
    { pollPostgres: async () => ({ ...page, baseline: true }) },
    ctx,
  );
  expect(first.events).toEqual([]);
  const idle = await pollPostgres(
    {
      pollPostgres: async (_id, _source, pos) => {
        expect(pos).toEqual(["8"]);
        return { ...page, records: [] };
      },
    },
    { ...ctx, cursor: first.cursor },
  );
  expect(idle.cursor).toBe(first.cursor);
});
test("event identities survive rescans but distinguish sources and updates", async () => {
  const first = await pollPostgres(vault, ctx);
  const second = await pollPostgres(vault, ctx);
  expect(first.events[0].id).toEqual(second.events[0].id);
  const other = { pollPostgres: async () => ({ ...page, origin: "other" }) };
  expect((await pollPostgres(other, ctx)).events[0].id).not.toBe(
    first.events[0].id,
  );
  await expect(
    pollPostgres(other, { ...ctx, cursor: first.cursor }),
  ).rejects.toThrow("source changed");
  await expect(pollPostgres(vault, { ...ctx, cursor: "{}" })).rejects.toThrow(
    "Invalid cursor",
  );
  await expect(
    pollPostgres(vault, { ...ctx, event: "change" }),
  ).rejects.toThrow();
});

test("failure backoff respects slower source intervals and caps exponential growth", () => {
  expect(pollRetryMs(0, "10")).toBe(15000);
  expect(pollRetryMs(1, "10")).toBe(30000);
  expect(pollRetryMs(0, "60")).toBe(60000);
  expect(pollRetryMs(80, "10")).toBe(3600000);
  expect(pollRetryMs(80, "86400")).toBe(86400000);
  expect(pollRetryMs(0, "invalid")).toBe(15000);
});

test("draft and activation contracts reject unsafe polling inputs", () => {
  const config = { ...initialConfig("postgresTrigger"), ...ctx.postgres };
  const node = { id: "watch", kind: "postgresTrigger", config };
  validateNode(node, false);
  validateNode({ ...node, config: initialConfig(node.kind) }, true);
  for (const invalid of [
    { interval: "0" },
    { interval: "86401" },
    { interval: "1.5" },
    { key: "" },
    { event: "delete" },
    { schema: 'a"b' },
    { table: "orders; SELECT 1" },
    { start: "last" },
    { credentialId: "" },
    { event: "change", timestamp: "id" },
  ]) {
    expect(() =>
      validateNode({ ...node, config: { ...config, ...invalid } }, false),
    ).toThrow();
  }
  expect(PostgresDiscoverySchema.safeParse({ polling: true }).success).toBe(
    false,
  );
  expect(
    WebhookActionSchema.safeParse({
      action: "activate",
      postgres: true,
      revision: 1,
      activeVersionId: null,
    }).success,
  ).toBe(true);
});
