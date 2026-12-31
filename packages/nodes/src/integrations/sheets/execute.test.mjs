import { expect, test } from "bun:test";
import { initialConfig } from "@workflow/node-definitions";
import {
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";
import { execute } from "./execute";

test("Sheets reads without input, parses fixed JSON and resolves mapped row values", async () => {
  const kind = "googleSheets";
  const config = {
    ...initialConfig(kind),
    credentialId: crypto.randomUUID(),
    spreadsheetId: "fixture-sheet",
  };
  const ctx = {
    nodeKey: "sheet",
    config,
    attempt: 1,
    inputs: [{ value: { rows: [["ok", 25]] } }],
  };
  const client = { request: async (body) => ({ status: 200, body }) };
  expect(previewHandlers[kind]).toBeUndefined();
  expect(replayableKinds).not.toContain(kind);
  expect(retryableKinds.has(kind)).toBe(false);
  expect((await execute(ctx, client)).out.rows).toBeNull();
  Object.assign(config, { operation: "update", value: '[["ok",25]]' });
  expect((await execute(ctx, client)).out.rows).toEqual([["ok", 25]]);
  Object.assign(config, {
    operation: "append",
    valueMode: "expression",
    value: "{{ $json.rows }}",
  });
  expect((await execute(ctx, client)).out.rows).toEqual([["ok", 25]]);
  await expect(execute({ ...ctx, attempt: 2 }, client)).rejects.toThrow();
});
