import type { HttpTarget } from "@workflow/types";
import type { CredentialDefinition } from "./definition";

export interface Permissions {
  readonly database?: "redis" | "mongodb" | "mysql" | "postgres";
  readonly http?: "authenticated" | "optional" | "anonymous";
  readonly credentials?: readonly CredentialDefinition[];
}
export function checkPermissions({
  http,
  database,
  credentials = [],
}: Permissions) {
  if (database !== undefined) {
    if (
      (database !== "postgres" &&
        database !== "redis" &&
        database !== "mongodb" &&
        database !== "mysql") ||
      http !== undefined ||
      credentials.length !== 1 ||
      credentials[0].kind !== database
    )
      throw new TypeError("Declare one matching database credential.");
    return;
  }
  if (
    credentials.some(
      (c) =>
        c.kind === "postgres" ||
        c.kind === "redis" ||
        c.kind === "mongodb" ||
        c.kind === "mysql",
    )
  )
    throw new TypeError("Database credentials require database access.");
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
