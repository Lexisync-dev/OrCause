import {
  defineCredential,
  type Permissions,
  permitsTarget,
} from "@workflow/sdk";
import type { HttpTarget, PlaygroundKind } from "@workflow/types";
import { approvedTarget } from "./http-request/policy";

const bearer = defineCredential({
  type: "http.bearer",
  version: 1,
  name: "Bearer token",
  kind: "bearer",
});
const apiKey = defineCredential({
  type: "http.apiKey",
  version: 1,
  name: "API key",
  kind: "apiKey",
});

// Host-reviewed permissions. A workflow cannot supply a permission or credential kind.
const permissions = {
  httpRequest: { http: "optional", credentials: [bearer, apiKey] },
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
