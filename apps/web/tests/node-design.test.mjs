import { expect, test } from "bun:test";
import { definitions } from "@workflow/node-definitions";
import {
  overlapsTile,
  tileWidth,
} from "../features/workflow-builder/canvas/alignment";
import {
  serialize,
  tile,
  wire,
} from "../features/workflow-builder/model/graph";
import { nodeDesign } from "../features/workflow-builder/nodes/node-design";
import { nodeFacts } from "../features/workflow-builder/nodes/node-status";
import { withoutTransform } from "../features/workflow-builder/nodes/test-bypass";

test("each operation has distinct pre-measurement geometry and room for dynamic ports", () => {
  const kinds = Object.keys(definitions);
  expect(
    new Set(
      kinds.map((k) => {
        const { width, height } = nodeDesign(k);
        return `${width}x${height}`;
      }),
    ).size,
  ).toBe(kinds.length);
  const sw = tile("switch", "sw", 0, 0);
  expect(tileWidth(sw)).toBe(244);
  expect(overlapsTile(sw, 232, 0)).toBe(true);
  expect(overlapsTile(sw, -232, 0)).toBe(false);
  expect(nodeDesign("switch", 9).height).toBe(252);
});
test("node facts keep zero counts and actual timings, ignoring unrelated arrays", () => {
  const facts = nodeFacts({
    attempts: [
      {
        nodeKey: "a",
        durationMs: 0,
        output: {
          out: { items: [], count: 0 },
          other: { items: [1] },
          extra: [],
        },
      },
    ],
  });
  expect(facts.get("a")).toEqual({
    durationMs: 0,
    counts: new Map([["out", 0]]),
  });
});
test("preview-only bypass keeps branch handles and never mutates the graph", () => {
  const graph = serialize({
    nodes: ["manual", "condition", "set", "output"].map((k, i) =>
      tile(k, String(i), 0, 0),
    ),
    edges: [wire("0", "1"), wire("1", "2", "yes"), wire("2", "3")],
  });
  expect(withoutTransform(graph, "2").edges[1]).toEqual({
    source: "1",
    sourcePort: "yes",
    target: "3",
  });
  expect(graph.edges.length).toBe(3);
  expect(withoutTransform(graph, "1")).toBeUndefined();
});
