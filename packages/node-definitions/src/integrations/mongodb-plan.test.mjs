import { expect, test } from "bun:test";
import { mongodbPlan } from "./mongodb-plan";

const base = { collection: "orders", operation: "find", limit: "2" };
test("ordered pages and bounded findOne", () => {
  expect(
    mongodbPlan(
      { ...base, sort: '{"cost":-1}', offset: "4", projection: '{"cost":1}' },
      { "order.cost": { $gte: 2 } },
    ),
  ).toMatchObject({
    limit: 2,
    skip: 4,
    sort: { cost: -1, _id: 1 },
    projection: { cost: 1 },
  });
  expect(mongodbPlan({ ...base, operation: "findOne" }, {}).limit).toBe(1);
  for (const f of [
    { $where: "x" },
    { a: { $regex: "x" } },
    { "a.constructor": 1 },
  ])
    expect(() => mongodbPlan(base, f)).toThrow();
  expect(() => mongodbPlan({ ...base, limit: "501" }, {})).toThrow();
});

test("guard mutation scopes and update operators", () => {
  for (const operation of ["deleteOne", "deleteMany"])
    for (const value of [{}, { cost: { $gt: 0 } }, { id: null }])
      expect(() => mongodbPlan({ ...base, operation }, value)).toThrow();
  expect(() =>
    mongodbPlan({ ...base, operation: "insertMany" }, [
      { a: 1 },
      { a: 2 },
      { a: 3 },
    ]),
  ).toThrow();
  for (const set of [{ _id: 1 }, { $inc: 1 }, { nested: { $where: 1 } }])
    expect(() =>
      mongodbPlan(
        { ...base, operation: "updateMany" },
        { filter: { id: 1 }, set },
      ),
    ).toThrow();
  expect(
    mongodbPlan(
      { ...base, operation: "upsert" },
      { filter: { id: 1 }, set: { "order.total": 2 } },
    ).set,
  ).toEqual({ "order.total": 2 });
});

test("restrict pipeline stages and extended types", () => {
  const c = { ...base, operation: "aggregate" };
  for (const stage of [
    { $out: "x" },
    { $merge: "x" },
    { $lookup: {} },
    { $group: { _id: null, n: { $function: {} } } },
    { $match: { x: { $oid: "invalid" } } },
  ])
    expect(() => mongodbPlan(c, [stage])).toThrow();
  expect(
    mongodbPlan(c, [
      { $match: { date: { $gte: { $date: "2020-01-01T00:00:00Z" } } } },
      { $group: { _id: "$kind", n: { $sum: 1 } } },
    ]).pipeline,
  ).toHaveLength(2);
});
