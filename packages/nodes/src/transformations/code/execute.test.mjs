import { expect, test } from "bun:test";
import { definitions, validateNode } from "@workflow/node-definitions";
import {
  handlers,
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";

const config = definitions.code.defaults;
test("Code accepts only bounded source and a supported mode", () => {
  const check = (patch) =>
    validateNode(
      { kind: "code", id: "custom", config: { ...config, ...patch } },
      false,
    );
  check({});
  for (const patch of [
    { source: "  " },
    { source: "é".repeat(8193) },
    { mode: "shell" },
    { socket: "invalid" },
  ])
    expect(() => check(patch)).toThrow();
  expect(previewHandlers.code).toBe(handlers.code);
  expect(replayableKinds).not.toContain("code");
  expect(retryableKinds.has("code")).toBe(false);
});
test("Code fails closed without a configured runner", async () => {
  await expect(
    handlers.code({ config, inputs: [{ value: {} }] }),
  ).rejects.toMatchObject({ code: "CODE_UNAVAILABLE" });
});

test("collection modes keep source indexes for each and reindex combined results", async () => {
  const items = [
    { index: 7, json: 11 },
    { index: 3, json: 4 },
  ];
  const value = { count: 2, items };
  const check = (mode, input, output) =>
    handlers.code(
      { config: { ...config, mode }, inputs: [{ value }] },
      undefined,
      async (job) => {
        expect(job.input).toEqual(input);
        return { ok: true, value: output };
      },
    );
  expect(await check("each", items, [22, 8])).toEqual({
    out: {
      count: 2,
      items: [
        { index: 7, json: 22 },
        { index: 3, json: 8 },
      ],
    },
  });
  expect(await check("all", [11, 4], [15])).toEqual({
    out: { count: 1, items: [{ index: 0, json: 15 }] },
  });
  await expect(check("all", [11, 4], {})).rejects.toMatchObject({
    code: "CODE_ARRAY",
  });
  await expect(
    handlers.code({
      config: { ...config, mode: "each" },
      inputs: [{ value: {} }],
    }),
  ).rejects.toMatchObject({ code: "CODE_COLLECTION" });
});
