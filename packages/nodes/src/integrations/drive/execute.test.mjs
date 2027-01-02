import { expect, test } from "bun:test";
import { initialConfig } from "@workflow/node-definitions";
import { execute } from "./execute";

test("upload uses mapped input and excludes automatic retries", async () => {
  const config = {
    ...initialConfig("googleDrive"),
    credentialId: crypto.randomUUID(),
    operation: "upload",
    valueMode: "expression",
    value: "{{ $json.file }}",
  };
  const ctx = {
    nodeKey: "drive",
    config,
    inputs: [{ value: { file: "report" } }],
    attempt: 1,
  };
  const client = { request: async (body) => ({ status: 200, body }) };
  expect((await execute(ctx, client)).out.value).toBe("report");
  await expect(execute({ ...ctx, attempt: 2 }, client)).rejects.toThrow();
});
