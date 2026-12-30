import { expect, test } from "bun:test";
import { defineNode, implementNode, runNode, testNode } from "../src";

const base = {
  type: "demo",
  version: 1,
  name: "Demo",
  ports: ["out"],
  properties: [{ key: "count", label: "Count", type: "integer", default: "1" }],
};
test("mock HTTP uses a single recorded JSON body and never falls through to a provider", async () => {
  const node = implementNode(
    defineNode({ ...base, http: "anonymous" }),
    async (ctx) => ({
      out: await ctx.http.request({ count: ctx.params.count }),
    }),
  );
  const response = { status: 200, body: { ok: true } };
  expect(await testNode(node, { config: { count: "2" }, response })).toEqual({
    output: { out: response },
    calls: [{ count: 2 }],
  });
  await expect(testNode(node)).rejects.toThrow("HTTP request failed");
  await expect(testNode(node, { response: { status: 500 } })).rejects.toThrow();
  await expect(
    testNode(node, { signal: AbortSignal.abort() }),
  ).rejects.toThrow();
  expect(() => runNode(node, { attempt: 1 }, {})).toThrow(
    "HTTP access unavailable",
  );
});
test("real and mock execution enforce context, versions, JSON and exact output ports", async () => {
  const definition = defineNode(base);
  const node = implementNode(definition, (ctx) => ({
    out: [ctx.params.count, "http" in ctx, "private" in ctx],
  }));
  expect(runNode(node, { private: true }, {}, { request() {} })).toEqual({
    out: [1, false, false],
  });
  await expect(
    testNode(node, { config: { definitionVersion: "3" } }),
  ).rejects.toThrow();
  for (const invalid of [
    {},
    { out: null, extra: true },
    { out: undefined },
    { out: NaN },
    { out: new Date() },
  ])
    await expect(
      testNode(implementNode(definition, async () => invalid)),
    ).rejects.toThrow();
});
test("test input and HTTP fixtures are isolated across calls", async () => {
  const input = { items: [1, 2] };
  const node = implementNode(defineNode(base), (ctx) => ({
    out: ctx.input.items.pop(),
  }));
  expect((await testNode(node, { input })).output).toEqual({ out: 2 });
  expect(input.items).toHaveLength(2);
});
