import { expect, test } from "bun:test";
import {
  layoutReferences,
  nodeLink,
  traceImpact,
} from "../features/dependencies/impact";

const first = {
  workflowId: "a",
  node: "send",
  label: "Send",
  kind: "httpRequest",
  credentialId: "key",
  version: 1,
  latest: true,
};
const next = {
  workflowId: "b",
  sourceId: "a",
  node: "watch",
  version: 2,
  latest: false,
};
test("resource impact follows error workflows, terminates cycles and excludes unrelated credentials", () => {
  const loop = { workflowId: "a", sourceId: "b" };
  expect([
    ...traceImpact(
      [first, next, loop, { workflowId: "c", credentialId: "other" }],
      "key",
    ),
  ]).toEqual([first, next, loop]);
  expect(nodeLink(next)).toBe("/versions?workflow=b&version=2&node=watch");
  expect(nodeLink(first)).toBe("/builder?workflow=a&version=1&node=send");
});
test("repeated bindings share endpoints and missing credentials stay separate", () => {
  const { nodes, columns } = layoutReferences([
    first,
    { ...first, node: "get" },
    next,
    { ...next, sourceId: null, broken: true },
  ]);
  expect(nodes[0].target).toBe(nodes[1].target);
  expect(nodes[2].target).not.toBe(nodes[3].target);
  expect(columns.filter((c) => c.owner)).toHaveLength(2);
  for (const owner of [true, false]) {
    const ys = columns.filter((c) => c.owner === owner).map((c) => c.y);
    for (let i = 1; i < ys.length; i++)
      expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(86);
  }
});
