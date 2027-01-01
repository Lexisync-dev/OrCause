import { expect, test } from "bun:test";
import {
  connectorKinds,
  connectors,
  initialConfig,
} from "@workflow/node-definitions";
import { previewHandlers, replayableKinds, retryableKinds } from "../registry";
import { connectorHandlers } from "./connectors";

for (const kind of connectorKinds)
  test(`${kind} requires a lease, validates mapped arguments and prevents automatic replays`, async () => {
    const config = {
      ...initialConfig(kind),
      credentialId: crypto.randomUUID(),
    };
    const ctx = { nodeKey: "send", config, attempt: 1, inputs: [] };
    const handler = connectorHandlers[kind];
    const send = async (op, args) => ({ op, args });
    await expect(handler(ctx)).rejects.toThrow();
    await expect(handler({ ...ctx, attempt: 2 }, send)).rejects.toThrow();
    expect(previewHandlers[kind]).toBeUndefined();
    expect(retryableKinds.has(kind)).toBe(false);
    expect(replayableKinds).not.toContain(kind);
    for (const [op, { example }] of Object.entries(
      connectors[kind].operations,
    )) {
      Object.assign(config, {
        operation: op,
        value: JSON.stringify(example),
        valueMode: "fixed",
      });
      expect((await handler(ctx, send)).out).toEqual({ op, args: example });
      Object.assign(config, {
        valueMode: "expression",
        value: "{{ $json.params }}",
      });
      expect(
        (
          await handler(
            { ...ctx, inputs: [{ value: { params: example } }] },
            send,
          )
        ).out,
      ).toEqual({ op, args: example });
      await expect(
        handler(
          {
            ...ctx,
            inputs: [{ value: { params: { ...example, unexpected: true } } }],
          },
          send,
        ),
      ).rejects.toThrow();
    }
  });
