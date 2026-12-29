import type { NodeExecutor, Outputs } from "@workflow/engine";
import { webhookTimeout } from "@workflow/errors";

// Only consume a committed outcome. A takeover can replay this handler safely.
export const execute: NodeExecutor = ({
  inputs,
  config,
  callback,
}): Outputs => {
  if (!callback) throw new Error("Missing webhook checkpoint.");
  const input = inputs[0].value;
  if (callback.body !== null) return { out: { input, body: callback.body } };
  if (config.onTimeout === "route")
    return { timeout: { input, timedOut: true } };
  throw webhookTimeout;
};
