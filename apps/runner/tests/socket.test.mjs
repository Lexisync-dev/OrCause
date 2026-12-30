import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startRunner } from "../src/server";
import { prepareSocket } from "../src/socket";

test("startup never removes a live socket or unrelated file", async () => {
  const dir = mkdtempSync(join(tmpdir(), "runner-start-"));
  const socket = join(dir, "job.sock");
  const file = join(dir, "existing");
  const live = startRunner(socket);
  try {
    writeFileSync(file, "keep");
    await expect(prepareSocket(file)).rejects.toThrow();
    expect(readFileSync(file, "utf8")).toBe("keep");
    await expect(prepareSocket(socket)).rejects.toThrow();
    expect(
      (await fetch("http://localhost/health", { unix: socket })).ok,
    ).toBeTrue();
  } finally {
    await live.stop(true);
    rmSync(dir, { recursive: true, force: true });
  }
});
