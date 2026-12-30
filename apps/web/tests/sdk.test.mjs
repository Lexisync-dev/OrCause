import { expect, test } from "bun:test";
import {
  restore,
  serialize,
  tile,
} from "../features/workflow-builder/model/graph";

test("new SDK tiles pin definitions and old drafts stay unpinned on restore", () => {
  const nodes = ["splitOut", "limit", "httpRequest"].map((kind) =>
    tile(kind, kind, 0, 0),
  );
  const draft = { name: "Test", nodes, edges: [] };
  for (const node of serialize(draft).nodes)
    expect(node.config.definitionVersion).toBe("1");
  delete nodes[0].data.config.definitionVersion;
  const restored = restore(JSON.stringify(draft));
  expect(restored.nodes[0].data.config).not.toHaveProperty("definitionVersion");
  nodes[0].data.config.definitionVersion = "999";
  expect(() => restore(JSON.stringify(draft))).toThrow("version");
});
