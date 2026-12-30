import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCode } from "@workflow/sandbox";
import { startRunner } from "../src/server";

const dir = mkdtempSync(join(tmpdir(), "code-runner-"));
const socket = join(dir, "runner.sock");
const server = startRunner(socket);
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
