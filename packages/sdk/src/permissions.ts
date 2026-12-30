import type { HttpTarget } from "@workflow/types";
import type { CredentialDefinition } from "./definition";

export interface Permissions {
  readonly http?: "authenticated" | "optional" | "anonymous";
  readonly credentials?: readonly CredentialDefinition[];
}
export function checkPermissions({ http, credentials = [] }: Permissions) {
  if (http === undefined || http === "anonymous") {
    if (credentials.length)
      throw new TypeError("Credentials require authenticated HTTP access.");
  } else if (
    !["authenticated", "optional"].includes(http) ||
    !credentials.length
  )
    throw new TypeError("Declare supported HTTP credentials.");
}

// A declaration can narrow the host's allowlist. It can never grant access by itself.
export function permitsTarget(
  permission: Permissions,
  target: HttpTarget,
  credentialId: unknown,
) {
  if (target.credentialId !== credentialId) return false;
  if (target.kind === null)
    return (
      credentialId === "" &&
      (permission.http === "anonymous" || permission.http === "optional")
    );
  return (
    (permission.http === "authenticated" || permission.http === "optional") &&
    Boolean(credentialId) &&
    !!permission.credentials?.some((c) => c.kind === target.kind)
  );
}
