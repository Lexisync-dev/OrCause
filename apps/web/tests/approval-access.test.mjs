import { expect, test } from "bun:test";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";

test("the web proxy distinguishes revoked membership from an API outage", async () => {
  const previous = process.env.WORKFLOW_ENV;
  const original = globalThis.fetch;
  process.env.WORKFLOW_ENV = "production";
  try {
    const request = new NextRequest("http://localhost/executions", {
      headers: { authorization: `Bearer ${"a".repeat(32)}` },
    });
    for (const [api, web] of [
      [200, 200],
      [401, 401],
      [403, 403],
      [500, 503],
    ]) {
      globalThis.fetch = async () => new Response(null, { status: api });
      expect((await proxy(request)).status).toBe(web);
    }
  } finally {
    globalThis.fetch = original;
    if (previous === undefined) delete process.env.WORKFLOW_ENV;
    else process.env.WORKFLOW_ENV = previous;
  }
});
