import { expect, test } from "bun:test";
import { mysqlPlan } from "./database-plan";

const config = {
  schema: "sales",
  table: "orders",
  columns: "id,name",
  operation: "select",
  orderBy: "id",
  direction: "desc",
  limit: "10",
  offset: "20",
};
test("MySQL paged projections bind values and filter nulls", () => {
  const value = "a' or true";
  const plan = mysqlPlan(config, { name: value, paid: null });
  expect(plan.text).toBe(
    "SELECT `id`, `name` FROM `sales`.`orders` WHERE `name` = ? AND `paid` IS NULL ORDER BY `id` DESC LIMIT 10 OFFSET 20",
  );
  expect(plan.values).toEqual([value]);
  for (const bad of [
    { columns: "id,id" },
    { table: "orders;" },
    { direction: "bad" },
    { limit: "501" },
    { offset: "-1" },
  ])
    expect(() => mysqlPlan({ ...config, ...bad }, {})).toThrow();
});
