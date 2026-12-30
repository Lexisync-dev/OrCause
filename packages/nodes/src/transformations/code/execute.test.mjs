import { expect, test } from "bun:test";
import { definitions, validateNode } from "@workflow/node-definitions";
import { handlers, replayableKinds, retryableKinds } from "../../registry";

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
  expect(replayableKinds).not.toContain("code");
  expect(retryableKinds.has("code")).toBe(false);
});
test("Code fails closed without a configured runner", async () => {
  await expect(
    handlers.code({ config, inputs: [{ value: {} }] }),
  ).rejects.toMatchObject({ code: "CODE_UNAVAILABLE" });
});
