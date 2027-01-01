import { expect, test } from "bun:test";
import { initialConfig } from "@workflow/node-definitions";
import {
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";
import { execute } from "./execute";

test("MongoDB maps input values and requires a leased client", async () => {
  const config = {
    ...initialConfig("mongodb"),

    collection: "orders",
    credentialId: crypto.randomUUID(),
    operation: "insertOne",
    valueMode: "mapping",
    value: JSON.stringify({
      version: 1,
      rows: [
        { target: "order.label", source: "$json.name", transform: "copy" },
      ],
    }),
  };
  const ctx = {
    nodeKey: "store",
    attempt: 1,
    config,
    inputs: [{ value: { name: "test", params: { id: 7 } } }],
  };
  const send = async (plan) =>
    plan.operation === "find" ? plan.filter : plan.insert;
  expect((await execute(ctx, send)).out).toEqual([
    { order: { label: "test" } },
  ]);
  Object.assign(config, {
    operation: "find",

    valueMode: "expression",
    value: "{{ $json.params }}",
  });
  expect((await execute(ctx, send)).out).toEqual({ id: 7 });
  await expect(execute(ctx)).rejects.toThrow();
  await expect(execute({ ...ctx, attempt: 2 }, send)).rejects.toThrow();
  expect(previewHandlers.mongodb).toBeUndefined();
  expect(replayableKinds).not.toContain("mongodb");
  expect(retryableKinds.has("mongodb")).toBe(false);
});
