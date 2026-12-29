import type { NodeExecutor } from "@workflow/engine";

// Only a persisted decision or a confirmed expiry can release a branch.
export const execute: NodeExecutor = ({ inputs, approval }) => {
  if (approval === undefined) throw new Error("Missing approval checkpoint.");
  const input = inputs[0].value;
  if (approval === null) return { timeout: { input, decision: "timeout" } };
  return { [approval.decision]: { input, ...approval } };
};
