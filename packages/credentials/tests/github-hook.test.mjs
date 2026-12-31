import { expect, test } from "bun:test";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import {
  createHookKey,
  verifyGithubHook,
  withHookSecret,
} from "../src/github-hook";

test("GitHub signatures bind exact bytes to the encrypted subscription key", () => {
  const old = process.env.WORKFLOW_CREDENTIAL_KEYS;
  try {
    process.env.WORKFLOW_CREDENTIAL_KEYS = `fixture:${randomBytes(32).toString("hex")}`;
    const id = randomUUID(),
      row = { id, ...createHookKey(id) },
      raw = Buffer.from('{"number":1}');
    const sig = withHookSecret(
      row,
      (key) => `sha256=${createHmac("sha256", key).update(raw).digest("hex")}`,
    );
    expect(verifyGithubHook(row, raw, sig)).toBe(true);
    expect(verifyGithubHook(row, Buffer.from('{"number": 1}'), sig)).toBe(
      false,
    );
    expect(verifyGithubHook(row, raw, "")).toBe(false);
    expect(() =>
      verifyGithubHook({ ...row, id: randomUUID() }, raw, sig),
    ).toThrow();
  } finally {
    if (old === undefined) delete process.env.WORKFLOW_CREDENTIAL_KEYS;
    else process.env.WORKFLOW_CREDENTIAL_KEYS = old;
  }
});
