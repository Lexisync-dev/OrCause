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

test("canvas frames reserve the caption below a shared square icon face", () => {
  for (const kind of Object.keys(definitions)) {
    expect(nodeDesign(kind)).toMatchObject({
      width: 160,
      height: 136,
      faceHeight: 88,
    });
  }
  const sw = tile("switch", "sw", 0, 0);
  expect(tileWidth(sw)).toBe(160);
  expect(overlapsTile(sw, 150, 0)).toBe(true);
  expect(overlapsTile(sw, -170, 0)).toBe(false);
  expect(overlapsTile(sw, 0, 120)).toBe(true);
  expect(nodeDesign("switch", 9)).toMatchObject({
    faceHeight: 252,
    height: 300,
  });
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
