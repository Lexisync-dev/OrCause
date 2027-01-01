import { expect, test } from "bun:test";
import {
  initialConfig,
  mongoChangeFilter,
  validateNode,
} from "@workflow/node-definitions";

const kind = "mongodbTrigger";
const config = {
  ...initialConfig(kind),
  collection: "orders",
  credentialId: crypto.randomUUID(),
};
test("MongoDB events and scalar filters are validated before publication", () => {
  validateNode({ id: "start", kind, config: initialConfig(kind) }, true);
  for (const event of ["insert", "update", "replace", "delete"])
    validateNode({ id: "start", kind, config: { ...config, event } }, false);
  for (const patch of [
    { collection: "system.users" },
    { credentialId: "" },
    { event: "drop" },
    { filter: '{"$where":"x"}' },
    { filter: '{"x":{"$gt":1}}' },
    { event: "delete", filter: '{"status":"paid"}' },
  ])
    expect(() =>
      validateNode(
        { id: "start", kind, config: { ...config, ...patch } },
        false,
      ),
    ).toThrow();
  expect(
    mongoChangeFilter({ ...config, filter: '{"order.cost":2,"_id":1}' }),
  ).toEqual({ "fullDocument.order.cost": 2, "documentKey._id": 1 });
});
