import { expect, test } from "bun:test";
import { defineNode, implementNode } from "../src";

test("database capability is explicit, isolated from HTTP and never retried", async () => {
  const spec = {
    type: "postgres",
    name: "PostgreSQL",
    version: 1,
    ports: ["out"],
    database: "postgres",
    properties: [],
    credentials: [
      { type: "postgres", kind: "postgres", name: "PostgreSQL", version: 1 },
    ],
  };
  for (const patch of [
    { credentials: [] },
    { database: "mongodb" },
    {
      database: undefined,
      http: "authenticated",
      credentials: [
        { type: "mongodb", kind: "mongodb", name: "MongoDB", version: 1 },
      ],
    },
    { database: "mysql" },
    {
      database: undefined,
      http: "authenticated",
      credentials: [
        { type: "mysql", kind: "mysql", name: "MySQL", version: 1 },
      ],
    },
    { http: "authenticated" },
    { database: undefined, http: "authenticated" },
  ])
    expect(() => defineNode({ ...spec, ...patch })).toThrow();
  const node = implementNode(defineNode(spec), async (ctx) => ({
    out: await ctx.database.execute(ctx.input),
  }));
  const db = { execute: async (value) => value };
  const run = (attempt, client) =>
    node.run(
      { attempt, input: 2 },
      { definitionVersion: "1" },
      undefined,
      client,
    );
  expect(() => run(1)).toThrow();
  expect(() => run(2, db)).toThrow();
  expect(await run(1, db)).toEqual({ out: 2 });
});
