import { expect, test } from "bun:test";
import { initialConfig } from "@workflow/node-definitions";
import {
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";
import { execute } from "./execute";

test("Redis maps input values and requires a leased client", async () => {
  const config = {
    ...initialConfig("redis"),

    credentialId: crypto.randomUUID(),
    operation: "get",
    valueMode: "mapping",
    value: JSON.stringify({
      version: 1,
      rows: [{ target: "key", source: "$json.name", transform: "copy" }],
    }),
  };
  const ctx = {
    nodeKey: "store",
    attempt: 1,
    config,
    inputs: [{ value: { name: "test", params: { key: "item" } } }],
  };
  const send = async (plan) => plan.key;
  expect((await execute(ctx, send)).out).toBe("test");
  Object.assign(config, {
    valueMode: "expression",
    value: "{{ $json.params }}",
  });
  expect((await execute(ctx, send)).out).toBe("item");
  await expect(execute(ctx)).rejects.toThrow();
  await expect(execute({ ...ctx, attempt: 2 }, send)).rejects.toThrow();
  expect(previewHandlers.redis).toBeUndefined();
  expect(replayableKinds).not.toContain("redis");
  expect(retryableKinds.has("redis")).toBe(false);
});
