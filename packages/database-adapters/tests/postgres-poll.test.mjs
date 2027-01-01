import { expect, test } from "bun:test";
import { rowQuery } from "../src/postgres/postgres-poll";

const source = {
  schema: "public",
  table: "orders",
  key: "id",
  event: "insert",
  start: "latest",
};
test("new rows baseline skips history, including the initially empty table case", () => {
  expect(rowQuery(source, null).text).toContain('ORDER BY r."id" DESC LIMIT 1');
  expect(rowQuery(source, []).text).toContain('ORDER BY r."id" ASC LIMIT 51');
  expect(rowQuery({ ...source, start: "existing" }, null).baseline).toBe(false);
  const q = rowQuery(source, ["9007199254740993"]);
  expect(q.values).toEqual(["9007199254740993"]);
  expect(q.text).toContain('WHERE r."id">$1');
  expect(() => rowQuery({ ...source, table: 'a"b' }, null)).toThrow();
  expect(() => rowQuery(source, ["1", "2"])).toThrow();
});
test("changes seek by precise UTC timestamp and integer tie-breaker", () => {
  const c = { ...source, event: "change", timestamp: "updated_at" };
  const cursor = ["11", "2026-12-01T03:00:00.000001Z"];
  const q = rowQuery(c, cursor);
  expect(q.values).toEqual(cursor);
  expect(q.text).toContain('(r."updated_at",r."id")>($2::timestamptz,$1)');
  expect(q.text).toContain('ORDER BY r."updated_at" ASC, r."id" ASC');
  expect(rowQuery(c, null).text).toContain(
    'ORDER BY r."updated_at" DESC, r."id" DESC',
  );
  expect(() => rowQuery(c, ["1"])).toThrow();
  expect(() => rowQuery({ ...c, timestamp: "invalid;" }, cursor)).toThrow();
});
