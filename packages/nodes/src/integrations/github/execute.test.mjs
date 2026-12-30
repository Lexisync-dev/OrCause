import { expect, test } from "bun:test";
import { initialConfig, validateNode } from "@workflow/node-definitions";
import {
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";
import { execute } from "./execute";

const config = {
  ...initialConfig("github"),
  credentialId: crypto.randomUUID(),
  repository: "org/repo",
  operation: "createPull",
  title: "Change",
  branch: "feature/a",
  base: "main",
  valueMode: "expression",
  value: "{{ $json.note }}",
};
test("PR branches and body are validated before external work", async () => {
  for (const branch of ["", "main", "../outside", "a?x"]) {
    expect(() =>
      validateNode(
        { id: "send", kind: "github", config: { ...config, branch } },
        false,
      ),
    ).toThrow();
  }
  const ctx = {
    nodeKey: "send",
    config,
    attempt: 1,
    inputs: [{ value: { note: "Ready" } }],
  };
  const client = {
    request: async (params) => ({ status: 200, body: params.value }),
  };
  expect(await execute(ctx, client)).toEqual({ out: "Ready" });
  await expect(execute({ ...ctx, attempt: 2 }, client)).rejects.toThrow();
  expect(previewHandlers.github).toBeUndefined();
  expect(replayableKinds).not.toContain("github");
  expect(retryableKinds.has("github")).toBe(false);
});
