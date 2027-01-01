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
