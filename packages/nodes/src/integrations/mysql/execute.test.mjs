import { expect, test } from "bun:test";
import { initialConfig } from "@workflow/node-definitions";
import {
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";
import { execute } from "./execute";

test("MySQL maps input values without interpolating SQL and requires a leased client", async () => {
  const config = {
    ...initialConfig("mysql"),
    schema: "sales",
    table: "orders",
    credentialId: crypto.randomUUID(),
    operation: "insert",
    valueMode: "mapping",
    value: JSON.stringify({
      version: 1,
      rows: [{ target: "label", source: "$json.name", transform: "copy" }],
    }),
  };
  const ctx = {
    nodeKey: "store",
    attempt: 1,
    config,
    inputs: [{ value: { name: "test", params: [7] } }],
  };
  const send = async (plan) => plan.values;
  expect((await execute(ctx, send)).out).toEqual(["test"]);
  Object.assign(config, {
    operation: "query",
    sql: "SELECT ? AS id",
    valueMode: "expression",
    value: "{{ $json.params }}",
  });
  expect((await execute(ctx, send)).out).toEqual([7]);
  await expect(execute(ctx)).rejects.toThrow();
  await expect(execute({ ...ctx, attempt: 2 }, send)).rejects.toThrow();
  expect(previewHandlers.mysql).toBeUndefined();
  expect(replayableKinds).not.toContain("mysql");
  expect(retryableKinds.has("mysql")).toBe(false);
});
