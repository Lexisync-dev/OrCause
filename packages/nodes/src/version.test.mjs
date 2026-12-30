import { expect, test } from "bun:test";
import { definitions, validateNode } from "@workflow/node-definitions";
import { checkNodeVersion } from "./registry";

test("authoring and leased execution reject unknown versions and preserve old graphs", () => {
  const legacy = {
    id: "sum",
    kind: "math",
    config: { field: "amount", operator: "add", value: "1" },
  };
  for (const draft of [true, false]) {
    validateNode(legacy, draft);
    expect(legacy.config).not.toHaveProperty("valueMode");
    for (const pin of ["2", "01"]) {
      const config = { ...legacy.config, definitionVersion: pin };
      expect(() => validateNode({ ...legacy, config }, draft)).toThrow(
        "version",
      );
      expect(() => checkNodeVersion("math", config)).toThrow("version");
    }
  }
  for (const [kind, definition] of Object.entries(definitions)) {
    checkNodeVersion(kind, {});
    checkNodeVersion(kind, { definitionVersion: String(definition.version) });
  }
});
