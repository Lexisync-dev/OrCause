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

test("writes bind parameters, bound matches and guard keys", () => {
  const write = (operation, input) =>
    mysqlPlan({ ...config, operation, conflict: "id" }, input);
  expect(write("insert", { id: 1 }).values).toEqual([1]);
  expect(write("upsert", { id: 1, name: "A" }).text).toContain(
    "ON DUPLICATE KEY UPDATE `name` = incoming.`name`",
  );
  expect(
    write("update", { set: { name: "B" }, where: { id: 1 } }).values,
  ).toEqual(["B", 1]);
  expect(write("delete", { id: 1 }).text).toEndWith("WHERE `id` = ? LIMIT 11");
  for (const [op, data] of [
    ["update", { set: { name: "bad" }, where: {} }],
    ["delete", {}],
    ["upsert", { name: 1 }],
    ["insert", { name: [] }],
  ])
    expect(() => write(op, data)).toThrow();
});

test("read-only SQL requires exactly matching positional parameters", () => {
  const query = (sql, values = []) =>
    mysqlPlan({ ...config, operation: "query", sql }, values);
  expect(query("SELECT ? AS name;", ["A"]).text).toBe("SELECT ? AS name");
  for (const sql of [
    "SELECT ?",
    "SELECT 1; DELETE FROM orders",
    "SELECT 1 INTO OUTFILE x",
    "SELECT /*!50000 sleep(1) */ 1",
    "SELECT @@version",
    "SELECT 1) UNION SELECT (1",
    "SELECT {{x}}",
    "CALL f()",
  ])
    expect(() => query(sql)).toThrow();
});
