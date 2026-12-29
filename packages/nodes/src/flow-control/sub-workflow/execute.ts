import type { NodeExecutor } from "@workflow/engine";
import { validateTriggerInput } from "@workflow/node-definitions";

export function acceptsChildInput(value: unknown) {
  try {
    const input = validateTriggerInput(value);
    return new TextEncoder().encode(JSON.stringify(input)).length <= 256 * 1024;
  } catch {
    return false;
  }
}

// Admission and suspension belong to the run transaction. This handler only
// forwards the immutable result, so a lost lease cannot repeat a child call.
export const execute: NodeExecutor = ({ childOutput }) => {
  if (!childOutput) throw new Error("Sub-workflow did not succeed.");
  return { out: childOutput };
};
