import { expect, test } from "bun:test";
import { readResult, validJob, validValue } from "../src";

const job = {
  version: 1,
  mode: "once",
  source: "return $json;",
  input: { quantity: 0 },
};
test("accept only the versioned, data-only envelope", () => {
  expect(validJob(job)).toBe(true);
  for (const patch of [
    { version: 2 },
    { mode: "invalid" },
    { mode: "each", input: [{ index: 2 }] },
    {
      mode: "each",
      input: [
        { index: 2, json: 1 },
        { index: 2, json: 2 },
      ],
    },
    { mode: "each", input: [{ index: 1000, json: null }] },
    { mode: "all", input: {} },
    { token: "extra" },
    { source: " " },
    { source: "é".repeat(8300) },
    { input: undefined },
  ])
    expect(validJob({ ...job, ...patch })).toBe(false);
});
test("bound JSON and reconstruct only public results", () => {
  for (const value of [
    NaN,
    Infinity,
    "\0",
    "\ud800",
    "x".repeat(262144),
    new Date(),
    JSON.parse(`${"[".repeat(13)}0${"]".repeat(13)}`),
  ])
    expect(validValue(value)).toBe(false);
  expect(readResult({ ok: true, value: false, detail: "hidden" })).toEqual({
    ok: true,
    value: false,
  });
  expect(
    readResult({ ok: false, code: "toString", message: "hidden" }),
  ).toEqual({ ok: false, code: "CODE_UNAVAILABLE" });
});
