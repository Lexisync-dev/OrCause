import type { PlaygroundResult } from "@workflow/contracts";
export function isBulkActionable(status: PlaygroundResult["status"]) {
  return status === "failed" || isActiveStatus(status);
}

export function isActiveStatus(status?: PlaygroundResult["status"]) {
  return status === "queued" || status === "running" || status === "waiting";
}
