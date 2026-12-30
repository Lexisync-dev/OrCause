import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCode } from "@workflow/sandbox";
import { startRunner } from "../src/server";

const dir = mkdtempSync(join(tmpdir(), "code-runner-"));
const socket = join(dir, "runner.sock");
const server = startRunner(socket, 1);
afterAll(async () => {
  await server.stop(true);
  rmSync(dir, { recursive: true, force: true });
});
const run = (source, input = null, signal) =>
  runCode({ version: 1, source, input, mode: "once" }, socket, signal);
test("isolated transformations over the private socket", async () => {
  expect(await run("return {total:$json.price*2};", { price: 5 })).toEqual({
    ok: true,
    value: { total: 10 },
  });
  expect(await run("globalThis.testValue=3;return 1;")).toEqual({
    ok: true,
    value: 1,
  });
  expect(await run("return typeof testValue;")).toEqual({
    ok: true,
    value: "undefined",
  });
});
test("errors from guest code stay private", async () => {
  for (const [source, code] of [
    ['throw Error("private")', "CODE_RUNTIME"],
    ["return +;", "CODE_SYNTAX"],
    ["return {x:undefined}", "CODE_OUTPUT"],
  ]) {
    expect(await run(source)).toEqual({ ok: false, code });
  }
});

test("interrupt loops and bound allocation without losing the runner", async () => {
  expect(await run("for(;;) {}")).toEqual({ ok: false, code: "CODE_TIMEOUT" });
  const result = await run("return new ArrayBuffer(32*1024*1024).byteLength");
  expect(result.ok).toBe(false);
  expect(await run("return 42")).toEqual({ ok: true, value: 42 });
});
test("backpressure and client abort release the slot before the guest deadline", async () => {
  const controller = new AbortController();
  const task = run("while(true){}", null, controller.signal);
  await Bun.sleep(120);
  expect(await run("return 1")).toEqual({ ok: false, code: "CODE_BUSY" });
  controller.abort();
  expect(await task).toEqual({ ok: false, code: "CODE_CANCELLED" });
  await Bun.sleep(160);
  expect(await run("return 2")).toEqual({ ok: true, value: 2 });
});
