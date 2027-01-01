import { expect, test } from "bun:test";
import { ObjectId } from "mongodb";
import { changeData } from "../src/mongodb/event";

const key = new ObjectId();
const change = {
  _id: { _data: "token" },
  ns: { db: "sales", coll: "orders" },
  operationType: "update",
  documentKey: { _id: key },
  updateDescription: { removedFields: ["paid"] },
  fullDocument: { at: new Date(0) },
};
test("stream data preserves BSON and excludes the checkpoint", () => {
  const { identity, body } = changeData(change);
  expect(body).toMatchObject({
    documentKey: { _id: { $oid: key.toHexString() } },
    fullDocument: { at: { $date: new Date(0).toISOString() } },
    updateDescription: change.updateDescription,
  });
  expect(JSON.stringify(body)).not.toContain("token");
  expect(changeData({ ...change, fullDocument: null }).identity).toBe(identity);
  expect(changeData({ ...change, operationType: "delete" }).body).toMatchObject(
    { fullDocument: null },
  );
  expect(() =>
    changeData({ ...change, fullDocument: { data: "x".repeat(64000) } }),
  ).toThrow();
});

import { checkpoint, resume } from "../src/mongodb/checkpoint";

test("checkpoints are bounded and bound to the original stream", () => {
  const token = { _data: "abcdef" };
  const cursor = checkpoint("a", token);
  expect(resume("a", cursor)).toEqual(token);
  expect(() => resume("b", cursor)).toThrow();
  expect(() => resume("a", "bad")).toThrow();
  expect(() => checkpoint("a", { _data: "a".repeat(4096) })).toThrow();
});

test("replacement events carry the new document without an update delta", () => {
  const { body } = changeData({ ...change, operationType: "replace" });
  expect(body).toMatchObject({
    operationType: "replace",
    fullDocument: { at: { $date: new Date(0).toISOString() } },
  });
  expect(body).not.toHaveProperty("updateDescription");
});
