import { expect, test } from "bun:test";
import { defaultsFor, defineNode, parseParams } from "../src";

const node = defineNode({
  type: "files.list",
  name: "List",
  version: 1,
  ports: ["out"],
  properties: [
    {
      key: "mode",
      label: "Scope",
      type: "select",
      options: { all: "All", one: "One" },
      default: "all",
    },
    {
      key: "id",
      label: "ID",
      type: "string",
      default: "",
      required: true,
      when: { key: "mode", values: ["one"] },
    },
    { key: "limit", label: "Limit", type: "integer", default: "10" },
  ],
});
test("defaults pin versions and conditional settings exclude stale values", () => {
  const config = defaultsFor(node);
  expect(config.definitionVersion).toBe("1");
  expect(
    parseParams(node, { ...config, id: "previous", credentialId: "ignored" }),
  ).toEqual({ mode: "all", id: "", limit: 10 });
  for (const patch of [
    { mode: "other" },
    { mode: "one" },
    { limit: "-2" },
    { limit: "1e2" },
    { limit: 1 },
    { definitionVersion: "2" },
  ])
    expect(() => parseParams(node, { ...config, ...patch })).toThrow();
});
