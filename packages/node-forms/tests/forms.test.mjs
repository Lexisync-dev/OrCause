import { expect, test } from "bun:test";
import { definitions } from "@workflow/node-definitions";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NodeForm } from "../src";
import { utcPickerValue } from "../src/NodeForm";

function form(kind, config = {}, slots = {}, onChange = () => {}) {
  const { properties, defaults } = definitions[kind];
  return renderToStaticMarkup(
    createElement(NodeForm, {
      properties,
      config: { ...defaults, ...config },
      slots,
      onChange,
    }),
  );
}
test("conditional controls retain a zoned timestamp and present its UTC equivalent", () => {
  expect(form("wait")).toContain("Duration");
  expect(form("wait")).not.toContain("Pick UTC");
  const until = "2031-01-02T02:05:24+05:00";
  const html = form("wait", { mode: "until", until });
  expect(html).not.toContain("Duration");
  expect(html).toContain(until);
  expect(html).toContain("2031-01-01T21:05:24");
  expect(utcPickerValue("2031-01-02T01:10")).toBe("");
  expect(utcPickerValue("invalid")).toBe("");
});
test("specialized editors are explicit and cannot fall back to a credential text field", () => {
  const html = form("webhook", { credentialId: "example-private-id" });
  expect(html).not.toContain("example-private-id");
  expect(html).toContain("specialized editor");
  expect(
    form("webhook", {}, { webhookCredential: () => "credential picker" }),
  ).toContain("credential picker");
});
test("missing value mode presents Fixed in a dropdown for legacy configurations", () => {
  const html = form("set", { valueMode: undefined });
  expect(html).toContain('role="combobox"');
  expect(html).toContain(">Fixed<");
  expect(html).not.toContain('role="radiogroup"');
});
test("expression and collection slots update just their schema key and retain hidden config", () => {
  let write;
  const slots = {
    expression: ({ change }) => {
      write = change;
      return "expression active";
    },
  };
  let next;
  expect(form("set", {}, slots)).not.toContain("expression active");
  expect(
    form("set", { field: "rate", valueMode: "expression" }, slots, (v) => {
      next = v;
    }),
  ).toContain("expression active");
  write("{{ $json.rate }}");
  expect(next.field).toBe("rate");
  expect(next.value).toBe("{{ $json.rate }}");
  form(
    "filter",
    { extra: "kept" },
    { collections: { filter: slots.expression } },
    (v) => {
      next = v;
    },
  );
  write("[]");
  expect(next.rules).toBe("[]");
  expect(next.extra).toBe("kept");
});
test("invalid integer values are described and JSON fields offer formatting", () => {
  expect(form("limit", { count: "-2" })).toContain("non-negative whole number");
  expect(form("manual")).toContain("Format");
  expect(form("httpRequest", { method: "GET" })).not.toContain("JSON body");
  expect(form("httpRequest", { method: "POST" })).toContain("JSON body");
});

import { integrationDefinition } from "@workflow/node-definitions";

test("SDK fields generate conditional controls with no version or execution data in the form", () => {
  const definition = integrationDefinition(
    {
      type: "limit",
      version: 1,
      name: "Limit",
      ports: ["out"],
      properties: [
        {
          key: "scope",
          label: "Scope",
          type: "select",
          options: { all: "All", custom: "Custom" },
          default: "all",
        },
        {
          key: "count",
          label: "How many",
          type: "integer",
          default: "1",
          help: "Whole items",
          when: { key: "scope", values: ["custom"] },
        },
      ],
    },
    { category: "transformations", color: "#000", hint: "" },
  );
  const render = (scope) =>
    renderToStaticMarkup(
      createElement(NodeForm, {
        properties: definition.properties,
        config: { ...definition.defaults, scope },
        onChange: () => {},
      }),
    );
  expect(render("all")).toContain('role="combobox"');
  expect(render("all")).not.toContain("How many");
  expect(render("custom")).toContain("How many");
  expect(render("custom")).toContain("Whole items");
  expect(render("custom")).not.toContain("definitionVersion");
  expect(() =>
    definition.validate({
      ...definition.defaults,
      scope: "custom",
      count: "NaN",
    }),
  ).toThrow();
});
