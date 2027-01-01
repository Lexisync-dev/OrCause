import { expect, test } from "bun:test";
import { storage } from "../src/s3/client";

test("S3 signed requests are scoped, bounded and read-only by default", async () => {
  const previous = process.env.WORKFLOW_S3_TARGETS;
  const profile = {
    id: "sales",
    region: "us-east-1",
    bucket: "demo-data",
    prefix: "orders/",
    accessKeyId: "EXAMPLEFIXTUREID",
  };
  process.env.WORKFLOW_S3_TARGETS = JSON.stringify([profile]);
  let writes = 0;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      if (!req.headers.get("authorization")?.startsWith("AWS4-HMAC-SHA256 "))
        return new Response(null, { status: 403 });
      const u = new URL(req.url);
      if (u.searchParams.get("prefix") === "orders/")
        return new Response(
          "<ListBucketResult><Contents><Key>orders/42</Key><Size>2</Size></Contents></ListBucketResult>",
        );
      if (req.method === "PUT" && (await req.text()) === "ok") writes++;
      return new Response(
        u.pathname.endsWith("big") ? "x".repeat(48001) : "ok",
        { headers: { etag: "fixture" } },
      );
    },
  });
  try {
    const driver = storage(server.url.origin);
    const key = "orders/42",
      s = AbortSignal.timeout(5000);
    const run = (op: string, args = { key }) =>
      driver.run("sales:fixture", op, args, s);
    await driver.test("sales:fixture", s);
    expect(await run("list")).toMatchObject({ objects: [{ key, bytes: 2 }] });
    expect(await run("get")).toMatchObject({ key, text: "ok" });
    expect(await run("head")).toMatchObject({ key, etag: "fixture" });
    for (const k of ["other/42", "orders/../other", "orders/big"])
      await expect(run("get", { key: k })).rejects.toThrow();
    const input = { key, text: "ok" };
    await expect(run("put", input)).rejects.toThrow();
    process.env.WORKFLOW_S3_TARGETS = JSON.stringify([
      { ...profile, allowWrites: true },
    ]);
    expect(await run("put", input)).toMatchObject({ key });
    expect(writes).toBe(1);
  } finally {
    server.stop(true);
    if (previous === undefined) delete process.env.WORKFLOW_S3_TARGETS;
    else process.env.WORKFLOW_S3_TARGETS = previous;
  }
});
