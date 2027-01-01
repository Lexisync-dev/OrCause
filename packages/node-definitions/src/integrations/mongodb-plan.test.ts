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
  ] as const)
    expect(() => mongodbPlan(base, f)).toThrow();
  expect(() => mongodbPlan({ ...base, limit: "501" }, {})).toThrow();
});
