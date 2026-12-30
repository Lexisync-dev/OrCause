import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scaffold } from "./integration-new.mjs";

test("the scaffold is executable, constrained to one directory and will not overwrite", () => {
  const root = mkdtempSync(join(tmpdir(), "sdk-scaffold-"));
  try {
    const modules = join(root, "node_modules/@workflow");
    mkdirSync(modules, { recursive: true });
    symlinkSync(join(import.meta.dir, "../packages/sdk"), join(modules, "sdk"));
    for (const bad of [
      "",
      "../other",
      "send/msg",
      "constructor",
      "Upper",
      "a--b",
    ])
      expect(() => scaffold(bad, root)).toThrow();
    const dir = scaffold("sample-message", root);
    expect(() => scaffold("sample-message", root)).toThrow();
    const result = Bun.spawnSync(
      [process.execPath, "--no-install", "test", "./execute.test.mjs"],
      { cwd: dir },
    );
    expect(result.exitCode, new TextDecoder().decode(result.stderr)).toBe(0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
