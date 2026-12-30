import { expect, test } from "bun:test";
import { bucketKey } from "../src";

test("bucket identities are opaque and delimiter safe", () => {
  const key = bucketKey(["provider", "account:resource"]);
  expect(key).not.toContain("account");
  expect(key).not.toBe(bucketKey(["provider:account", "resource"]));
  expect(() => bucketKey([""])).toThrow();
});
