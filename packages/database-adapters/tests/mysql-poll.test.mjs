import { expect, test } from "bun:test";
import { mysqlRowQuery } from "../src/mysql/poll";

const source = { table: "orders", key: "id", event: "insert", start: "latest" };
test("empty baseline, backlog and unsigned integer cursors", () => {
  expect(mysqlRowQuery(source, null).text).toContain("DESC LIMIT 1");
  expect(mysqlRowQuery(source, []).text).toContain("ASC LIMIT 51");
  expect(mysqlRowQuery({ ...source, start: "existing" }, null).baseline).toBe(
    false,
  );
  const q = mysqlRowQuery(source, ["18446744073709551615"]);
  expect(q.text).toContain("CAST(? AS DECIMAL(20,0))");
  expect(q.values).toEqual(["18446744073709551615"]);
  for (const cursor of [["18446744073709551616"], ["1", "2"], ["bad"]])
    expect(() => mysqlRowQuery(source, cursor)).toThrow();
  expect(() => mysqlRowQuery({ ...source, key: "id;drop" }, null)).toThrow();
});
