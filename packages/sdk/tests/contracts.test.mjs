import { expect, test } from "bun:test";
import { assertIdentity } from "../src";

test("stable integration identifiers and positive versions", () => {
  const valid = { type: "chat.sendMessage", name: "Send message", version: 1 };
  assertIdentity(valid);
  for (const type of [
    "",
    "x..y",
    "../x",
    "__proto__",
    "a.constructor",
    "foo.bar/1",
  ])
    expect(() => assertIdentity({ ...valid, type })).toThrow();
  for (const version of [0, -1, "1", 1.5, Infinity, 2 ** 53])
    expect(() => assertIdentity({ ...valid, version })).toThrow();
});
