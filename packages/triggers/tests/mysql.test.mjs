import { expect, test } from "bun:test";
import { MysqlDiscoverySchema, WebhookActionSchema } from "@workflow/contracts";
import { initialConfig, validateNode } from "@workflow/node-definitions";

const credentialId = crypto.randomUUID();
const ctx = {
  credentialId,
  event: "insert",
  cursor: null,
  mysql: {
    credentialId,
    schema: "sales",
    table: "orders",
    event: "insert",
    key: "id",
    interval: "60",
    start: "latest",
  },
};
test("draft and activation contracts reject unsafe polling inputs", () => {
  const config = { ...initialConfig("mysqlTrigger"), ...ctx.mysql };
  const node = { id: "watch", kind: "mysqlTrigger", config };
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
  expect(MysqlDiscoverySchema.safeParse({ polling: true }).success).toBe(false);
  expect(
    WebhookActionSchema.safeParse({
      action: "activate",
      mysql: true,
      revision: 1,
      activeVersionId: null,
    }).success,
  ).toBe(true);
});

import { validateMysqlTrigger } from "@workflow/node-definitions";
import { databasePage } from "../src/providers/database-page";

test("source-bound checkpoints preserve exact keys, deduplicate rescans and reject retargeting", async () => {
  const config = { ...ctx.mysql, event: "change", timestamp: "updated_at" };
  const pos = ["18446744073709551615", "2027-01-01T01:00:00.000001Z"];
  const poll = (cursor, origin = "mysql-source", position = pos) =>
    databasePage(
      { ...ctx, event: "change", cursor },
      config,
      validateMysqlTrigger,
      async (_id, _source, last) => {
        if (cursor) expect(last).toEqual(pos);
        return {
          origin,
          baseline: false,
          hasMore: false,
          records: [{ position, row: { id: position[0] } }],
        };
      },
    );
  const first = await poll(null);
  expect((await poll(null)).events).toEqual(first.events);
  expect(
    (
      await poll(first.cursor, undefined, [
        pos[0],
        "2027-01-01T01:00:00.000002Z",
      ])
    ).events[0].id,
  ).not.toEqual(first.events[0].id);
  await expect(poll(first.cursor, "different")).rejects.toThrow(
    "source changed",
  );
  await expect(poll("{}")).rejects.toThrow("Invalid cursor");
});
