import { expect, test } from "bun:test";
import { firstCodeIssue } from "../features/workflow-builder/inspector/code-diagnostics";
import {
  nodeTestGraph,
  testThroughGraph,
} from "../features/workflow-builder/inspector/node-test";
import { tile, wire } from "../features/workflow-builder/model/graph";

test("JavaScript diagnostics report a position without executing code", () => {
  expect(firstCodeIssue("throw new Error();")).toBeUndefined();
  expect(firstCodeIssue("return { cost: $json.price * 2 };")).toBeUndefined();
  expect(firstCodeIssue("const x = 1;\nreturn +;")?.message).toContain(
    "line 2",
  );
  expect(firstCodeIssue("é".repeat(8193))?.message).toContain("16 KiB");
  expect(firstCodeIssue("  ")?.severity).toBe("error");
});
test("isolated and upstream previews preserve the source and include no downstream steps", () => {
  const code = tile("code", "transform", 1, 0);
  code.data.config.source = "return {total:$json.n * 10};";
  const graph = nodeTestGraph(code, { n: 2 });
  expect(graph.nodes[1].config).toMatchObject({
    source: code.data.config.source,
    mode: "once",
  });
  const nodes = [
    tile("manual", "start", 0, 0),
    code,
    tile("httpRequest", "post", 2, 0),
  ];
  const edges = [wire("start", "transform"), wire("transform", "post")];
  expect(
    testThroughGraph("transform", { nodes, edges }, '{"n":3}').nodes.map(
      (n) => n.id,
    ),
  ).toEqual(["start", "transform"]);
});
