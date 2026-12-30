import { expect, test } from "bun:test";
import { initialConfig, validateNode } from "@workflow/node-definitions";
import {
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";
import { execute } from "./execute";

test("Slack requires a bot and sends resolved text once on a leased run", async () => {
  const kind = "slackSend",
    config = {
      ...initialConfig(kind),
      credentialId: crypto.randomUUID(),
      channel: "C12345678",
      valueMode: "expression",
      value: "{{ $json.note }}",
    };
  validateNode({ id: "notify", kind, config }, false);
  const ctx = {
    nodeKey: "notify",
    config,
    attempt: 1,
    inputs: [{ value: { note: "Hi" } }],
  };
  expect(previewHandlers[kind]).toBeUndefined();
  expect(retryableKinds.has(kind)).toBe(false);
  expect(replayableKinds).not.toContain(kind);
  await expect(execute(ctx)).rejects.toThrow();
  const client = { request: async (body) => ({ status: 200, body }) };
  expect(await execute(ctx, client)).toEqual({
    out: { channel: config.channel, text: "Hi" },
  });
  await expect(execute({ ...ctx, attempt: 2 }, client)).rejects.toThrow();
  for (const patch of [
    { credentialId: "" },
    { channel: "U12345678" },
    { valueMode: "fixed", value: " " },
    { retries: "1" },
  ])
    expect(() =>
      validateNode(
        { id: "notify", kind, config: { ...config, ...patch } },
        false,
      ),
    ).toThrow();
});
