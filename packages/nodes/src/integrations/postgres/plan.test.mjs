import { expect, test } from "bun:test";
import { postgresPlan } from "@workflow/node-definitions";

const settings = {
  operation: "select",
  schema: "public",
  table: "Orders",
  columns: "id, total",
  direction: "desc",
  orderBy: "id",
  limit: "25",
};
const plan = (change, value = {}) =>
  postgresPlan({ ...settings, ...change }, value);
test("select quotes fixed names and binds filter values and row limit", () => {
  const result = plan({}, { status: "user's value", deleted_at: null });
  expect(result.text).toBe(
    'SELECT "id", "total" FROM "public"."Orders" WHERE "status" = $1 AND "deleted_at" IS NULL ORDER BY "id" DESC LIMIT $2',
  );
  expect(result.values).toEqual(["user's value", 25]);
  for (const patch of [
    { limit: "501" },
    { orderBy: "id DESC" },
    { table: "public.orders" },
    { columns: "id,id" },
    { direction: "other" },
  ])
    expect(() => plan(patch)).toThrow();
  for (const value of [[1], { a: {} }, { "a.b": 1 }])
    expect(() => plan({}, value)).toThrow();
});
test("writes bind values and require explicit filters or conflict keys", () => {
  const row = { id: 7, total: 25 };
  expect(plan({ operation: "insert" }, row).values).toEqual([7, 25]);
  expect(plan({ operation: "upsert", conflict: "id" }, row).text).toEndWith(
    'ON CONFLICT ("id") DO UPDATE SET "total" = EXCLUDED."total"',
  );
  expect(
    plan({ operation: "update" }, { set: { total: 22 }, where: { id: 7 } })
      .values,
  ).toEqual([22, 7]);
  expect(plan({ operation: "delete" }, { id: 7 }).text).toBe(
    'DELETE FROM "public"."Orders" WHERE "id" = $1',
  );
  for (const operation of ["insert", "update", "delete"])
    expect(() => plan({ operation })).toThrow();
  expect(() =>
    plan({ operation: "update" }, { set: row, where: {} }),
  ).toThrow();
  expect(() =>
    plan({ operation: "upsert", conflict: "absent" }, row),
  ).toThrow();
});
test("SQL stays fixed, query values are bounded positional parameters", () => {
  const sql = "SELECT $1::text AS label";
  expect(plan({ operation: "query", sql: `${sql};` }, ["a;b"])).toEqual({
    text: sql,
    values: ["a;b"],
    limit: 25,
    mode: "query",
  });
  for (const source of [
    "DELETE FROM sales",
    "SELECT 1; SELECT 2",
    "SELECT {{ $json.x }}",
  ])
    expect(() => plan({ operation: "query", sql: source }, [])).toThrow();
  for (const input of [{}, Array(65).fill(0), ["x".repeat(61000)]])
    expect(() => plan({ operation: "query", sql }, input)).toThrow();
});
