import { httpRequestNode } from "@workflow/node-definitions";
import { type Permissions, permitsTarget } from "@workflow/sdk";
import type { HttpTarget, PlaygroundKind } from "@workflow/types";
import { approvedTarget } from "./http-request/policy";

// Host-reviewed permissions. A workflow cannot supply a permission or credential kind.
const permissions = {
  httpRequest: httpRequestNode,
} as const satisfies Partial<Record<PlaygroundKind, Permissions>>;
export type HttpKind = keyof typeof permissions;
export function isHttpKind(kind: string): kind is HttpKind {
  return Object.hasOwn(permissions, kind);
}
export function integrationTarget(
  kind: HttpKind,
  targets: HttpTarget[],
  config: Record<string, unknown>,
) {
  const target = approvedTarget(targets, config);
  if (
    target &&
    isHttpKind(kind) &&
    permitsTarget(permissions[kind], target, config.credentialId)
  )
    return target;
}
