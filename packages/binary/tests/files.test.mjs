import { expect, test } from "bun:test";
import { decodeFile, file, maxFileBytes, readFileResponse } from "../src";

test("bounded file envelopes survive JSON and reject tampering", () => {
  const bytes = Buffer.alloc(maxFileBytes, 255);
  const value = file("data.bin", "application/octet-stream", bytes);
  expect(decodeFile(JSON.parse(JSON.stringify(value))).bytes).toEqual(
    new Uint8Array(bytes),
  );
  for (const patch of [
    { size: 0 },
    { base64: "?" },
    { name: "../a" },
    { mime: "test/plain\nX: a" },
  ])
    expect(() => decodeFile({ ...value, ...patch })).toThrow();
  expect(() =>
    file("a", "text/plain", Buffer.alloc(maxFileBytes + 1)),
  ).toThrow();
});
test("stream bounds and token redaction do not trust headers", async () => {
  for (const body of ["private", Buffer.alloc(maxFileBytes + 1)])
    await expect(
      readFileResponse(new Response(body), "file", "private"),
    ).rejects.toThrow();
  expect(
    (await readFileResponse(new Response("abc"), "file", "private")).size,
  ).toBe(3);
});
