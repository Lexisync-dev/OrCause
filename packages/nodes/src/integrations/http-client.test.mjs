import { expect, test } from "bun:test";
import { createHttpClient } from "./http-client";
import { parseHttpTargets } from "./http-request/policy";
import { createRateLimiter } from "./rate-limit";

test("sliding window is shared by target and credential, and expires at one minute", () => {
  let now = 0;
  const take = createRateLimiter(() => now);
  const target = {
    url: "https://example.test/",
    method: "GET",
    requestsPerMinute: 2,
  };
  for (const bad of ["1", 0, -1, 1.5, null, 10001])
    expect(() =>
      parseHttpTargets(
        JSON.stringify([{ ...target, requestsPerMinute: bad }]),
        false,
      ),
    ).toThrow();
  expect(take(target)).toBe(true);
  now = 1;
  expect(take({ ...target })).toBe(true);
  expect(take(target)).toBe(false);
  expect(take({ ...target, credentialId: "other" })).toBe(true);
  now = 60000;
  expect(take(target)).toBe(true);
  expect(take(target)).toBe(false);
});
test("one scoped call per attempt and no network on excess requests", async () => {
  let calls = 0;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      calls++;
      return Response.json({
        ok:
          request.headers.get("authorization") === "Bearer fixture" &&
          (await request.json()).ok,
      });
    },
  });
  try {
    const config = {
      url: server.url.href,
      method: "POST",
      credentialId: crypto.randomUUID(),
    };
    const targets = parseHttpTargets(
      JSON.stringify([
        { ...config, kind: "bearer", response: "json", requestsPerMinute: 1 },
      ]),
      true,
    );
    const make = (attempt = 1) =>
      createHttpClient(
        "httpRequest",
        { config, attempt },
        { targets, authorize: (_, send) => send("fixture") },
      );
    expect(() => make(2)).toThrow();
    const client = make();
    expect(await client.request({ ok: true })).toEqual({
      status: 200,
      body: { ok: true },
    });
    await expect(client.request({ ok: true })).rejects.toThrow();
    await expect(make().request({ ok: true })).rejects.toThrow();
    expect(calls).toBe(1);
  } finally {
    server.stop(true);
  }
});
