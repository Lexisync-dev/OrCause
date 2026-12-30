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
test("guest sees JSON without host globals, process credentials or network APIs", async () => {
  const result =
    await run(`return [typeof process, typeof Bun, typeof require, typeof fetch,
    typeof WebSocket, typeof XMLHttpRequest, typeof Deno, typeof setTimeout, typeof job];`);
  expect(result).toEqual({ ok: true, value: Array(9).fill("undefined") });
});
test("malformed envelopes never execute and errors stay bounded", async () => {
  const url = "http://localhost/v1/execute";
  for (const body of [
    "{",
    JSON.stringify({
      source: "return true;",
      version: 1,
      input: null,
      mode: "once",
      extra: true,
    }),
  ]) {
    const res = await fetch(url, { method: "POST", body, unix: socket });
    expect(await res.json()).toEqual({ ok: false, code: "CODE_INPUT" });
  }
  for (const source of [
    "return Promise.resolve(1);",
    "return [NaN];",
    "return 3n;",
    "const v={};v.self=v;return v;",
    "return 'x'.repeat(262144);",
    "return {text:'\\u0000'};",
  ]) {
    expect(await run(source)).toEqual({ ok: false, code: "CODE_OUTPUT" });
  }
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

test("collection input is processed in order with one budget per job", async () => {
  const send = (mode, source, input) =>
    runCode({ version: 1, mode, source, input }, socket);
  expect(
    await send("each", "return $json * $index;", [
      { index: 4, json: 3 },
      { index: 1, json: 10 },
    ]),
  ).toEqual({ ok: true, value: [12, 10] });
  expect(await send("all", "return $items.filter(n=>n>1);", [1, 2, 3])).toEqual(
    { ok: true, value: [2, 3] },
  );
  expect(await send("each", "return $json;", [])).toEqual({
    ok: true,
    value: [],
  });
  expect(
    await send("each", "if ($index) throw 1; return 1;", [
      { index: 0, json: 1 },
      { index: 1, json: 1 },
    ]),
  ).toEqual({ ok: false, code: "CODE_RUNTIME" });
});
