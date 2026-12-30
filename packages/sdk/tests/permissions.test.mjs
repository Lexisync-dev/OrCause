import { expect, test } from "bun:test";
import { defineCredential, defineNode, permitsTarget } from "../src";

const auth = defineCredential({
  type: "chat.auth",
  version: 1,
  kind: "bearer",
  name: "Chat",
});
const authenticated = { kind: "bearer", credentialId: "fixture" };
const anonymous = { kind: null, credentialId: "" };
test("HTTP and credential use require explicit grants and matching IDs and kinds", () => {
  const permission = { http: "authenticated", credentials: [auth] };
  expect(permitsTarget({}, anonymous, "")).toBe(false);
  expect(permitsTarget(permission, authenticated, "fixture")).toBe(true);
  expect(permitsTarget(permission, authenticated, "other")).toBe(false);
  expect(
    permitsTarget(permission, { ...authenticated, kind: "apiKey" }, "fixture"),
  ).toBe(false);
  expect(permitsTarget(permission, anonymous, "")).toBe(false);
  expect(permitsTarget({ http: "anonymous" }, anonymous, "")).toBe(true);
  const base = {
    type: "demo",
    version: 1,
    name: "Demo",
    ports: ["out"],
    properties: [],
  };
  expect(() => defineNode({ ...base, credentials: [auth] })).toThrow();
  expect(() => defineNode({ ...base, http: "authenticated" })).toThrow();
});
