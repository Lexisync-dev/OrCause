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

test("changes retain microseconds and paginate timestamp ties by id", () => {
  const changed = { ...source, event: "change", timestamp: "updated_at" };
  const q = mysqlRowQuery(changed, [
    "9007199254740993",
    "2027-01-01T00:00:00.000001Z",
  ]);
  expect(q.values).toEqual([
    "2027-01-01 00:00:00.000001",
    "2027-01-01 00:00:00.000001",
    "9007199254740993",
  ]);
  expect(q.text).toContain("ORDER BY r.`updated_at` ASC, r.`id` ASC");
  expect(mysqlRowQuery(changed, null).text).toContain(
    "ORDER BY r.`updated_at` DESC, r.`id` DESC LIMIT 1",
  );
  for (const pos of [["1"], ["1", "invalid"]])
    expect(() => mysqlRowQuery(changed, pos)).toThrow();
  expect(() => mysqlRowQuery({ ...changed, timestamp: "bad;" }, [])).toThrow();
});
