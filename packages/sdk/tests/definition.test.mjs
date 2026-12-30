import { expect, test } from "bun:test";
import { defineCredential, defineNode } from "../src";

const prop = {
  key: "team",
  label: "Team",
  type: "select",
  default: "one",
  options: { one: "One" },
};
const node = {
  type: "chat.send",
  version: 1,
  name: "Send",
  ports: ["out"],
  properties: [prop],
};
test("metadata is detached from mutable author input", () => {
  const def = defineNode(node);
  expect(Object.isFrozen(def.properties[0].options)).toBe(true);
  expect(Object.isFrozen(prop.options)).toBe(false);
});
test("invalid properties and duplicate keys fail registration", () => {
  for (const properties of [
    [prop, prop],
    [{ ...prop, default: "missing" }],
    [{ ...prop, when: { key: "ghost", values: ["one"] } }],
    [{ ...prop, key: "definitionVersion" }],
  ])
    expect(() => defineNode({ ...node, properties })).toThrow();
  expect(() => defineNode({ ...node, ports: ["out", "out"] })).toThrow();
});
test("credential declarations cannot contain values", () => {
  const credential = {
    type: "chat.auth",
    kind: "bearer",
    version: 1,
    name: "Chat",
  };
  expect(defineCredential(credential)).toEqual(credential);
  expect(() => defineCredential({ ...credential, value: "fixture" })).toThrow();
});
