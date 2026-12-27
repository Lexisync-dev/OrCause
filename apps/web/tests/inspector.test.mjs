import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Inspector } from "../features/workflow-builder/inspector/Nodes";
import { tile } from "../features/workflow-builder/model/graph";

const render = (props) => renderToStaticMarkup(createElement(Inspector, props));

test("inspector keeps validation and the editable name above searchable tabs", () => {
  const node = tile("condition", "check", 0, 0, "Check total");
  const html = render({
    node,
    graph: { nodes: [node], edges: [] },
    navigate: () => {},
    issues: ["Connect this node"],
  });
  expect(html).toContain('value="Check total"');
  expect(html).toContain(">Condition</h2>");
  expect(html).toContain("Node name");
  expect(html).toContain("Connect this node");
  expect(html.indexOf("Connect this node")).toBeLessThan(
    html.indexOf('role="tablist"'),
  );
  expect(html).toContain('aria-label="Find parameter"');
  expect(html).toContain('aria-label="Switch node"');
  expect(html).toMatch(/<button[^>]*aria-selected="true"[^>]*>Parameters/);
  expect(html).toContain(">Links</button>");
  expect(html.indexOf('id="setting-field"')).toBeLessThan(
    html.indexOf("Delete node"),
  );
  expect(html).not.toContain("Error handling");
});

test("inspector summarizes configured failure routing and retry count", () => {
  const node = tile("math", "amount", 0, 0);
  Object.assign(node.data.config, { onError: "route", retries: "2" });
  const html = render({ node });
  expect(html).toContain("Calculate a value");
  expect(html).toContain("Use separate Error output · 2 retries");
  expect(html).toContain('id="backoff"');
  expect(html).toContain(">Settings</button>");
  expect(html.indexOf("Error handling")).toBeLessThan(
    html.indexOf('id="backoff"'),
  );
  expect(html.match(/<details[^>]* open=""/g)).toHaveLength(1);
});

test("the empty and grouped inspectors do not expose single-node edits", () => {
  expect(render({})).toContain("No node selected");
  const html = render({
    selection: { count: 3, connections: 1, hasTrigger: true },
  });
  expect(html).toContain("3 nodes selected");
  expect(html).toContain("1 internal connection");
  expect(html).toContain("Deselect the trigger");
  expect(html).not.toContain("Delete node");
});

test("the inspector offers expansion only when a node can be edited", () => {
  const node = tile("math", "amount", 0, 0);
  expect(render({ node, expand: () => {} })).toContain("Expand node editor");
  expect(render({ node })).not.toContain("Expand node editor");
});
