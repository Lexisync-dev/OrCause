import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";

export const subWorkflowDefinition: NodeDefinition = {
  type: "subWorkflow",
  category: "flow-control",
  version: 1,
  ports: ["out"],
  name: "Execute Sub-workflow",
  color: "#4478C0",
  properties: [{ key: "versionId", label: "Published version" }],
  defaults: { versionId: "" },
  hint: "Pass the incoming object to a published manual workflow. Run waits for its result, keyed by final node and port. A draft test cannot start another workflow.",
  validate({ versionId }) {
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(versionId))
      invalid("Choose a published sub-workflow version.");
  },
};
