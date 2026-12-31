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
