import {
  type ConnectorKind,
  connectorKinds,
  isOAuthAction,
  type OAuthAction,
  oauthActions,
  oauthCatalog,
} from "@workflow/types";
import {
  assertIdentity,
  assertKey,
  type ExecutionInput,
  type Identity,
  type Json,
} from "./contracts";
import type { HttpClient } from "./http";
import { checkPermissions, type Permissions } from "./permissions";

export interface CredentialDefinition extends Identity {
  readonly oauthAction?: OAuthAction;
  readonly kind:
    | "bearer"
    | "apiKey"
    | "slackBot"
    | "githubPat"
    | "googleOAuth"
    | ConnectorKind
    | "redis"
    | "mongodb"
    | "mysql"
    | "postgres";
}
export type Property = {
  readonly key: string;
  readonly label: string;
  readonly default: string;
  readonly required?: boolean;
  readonly help?: string;
  readonly when?: { readonly key: string; readonly values: readonly string[] };
} & (
  | {
      readonly type: "string";
      readonly multiline?: boolean;
      readonly expressionMode?: string;
      readonly editor?: "json";
    }
  | { readonly type: "integer" }
  | {
      readonly type: "select";
      readonly options: Readonly<Record<string, string>>;
    }
);

export interface Definition extends Identity, Permissions {
  readonly properties: readonly Property[];
  readonly ports: readonly string[];
}

export type Params<D extends Definition> = {
  readonly [P in D["properties"][number] as P["key"]]: P extends {
    type: "integer";
  }
    ? number
    : P extends { type: "select"; options: infer O }
      ? keyof O & string
      : string;
};
export type Results<D extends Definition> = Record<D["ports"][number], Json>;

// The host binds a single operation and its credential. SDK code can only supply data.
export interface DatabaseClient {
  execute(value: Json): Promise<Json>;
}

export type Context<D extends Definition> = ExecutionInput &
  (D extends { connector: ConnectorKind }
    ? { readonly connector: DatabaseClient }
    : unknown) &
  (D extends { database: "postgres" | "redis" | "mongodb" | "mysql" }
    ? { readonly database: DatabaseClient }
    : unknown) &
  (D extends { http: string } ? { readonly http: HttpClient } : unknown) & {
    readonly params: Params<D>;
  };
export type Implementation<D extends Definition> = (
  ctx: Context<D>,
) => Results<D> | Promise<Results<D>>;

export function defineCredential<const C extends CredentialDefinition>(
  credential: C,
): Readonly<C> {
  assertIdentity(credential);
  const action = credential.oauthAction;
  if (
    action !== undefined &&
    (!isOAuthAction(action) ||
      oauthCatalog[oauthActions[action].provider].kind !== credential.kind)
  )
    throw TypeError("OAuth action does not match credential kind.");
  if (
    ![
      "apiKey",
      "bearer",
      "slackBot",
      "githubPat",
      "googleOAuth",
      ...connectorKinds,
      "redis",
      "mongodb",
      "mysql",
      "postgres",
    ].includes(credential.kind) ||
    Object.keys(credential).some(
      (k) => !["type", "kind", "version", "name", "oauthAction"].includes(k),
    )
  )
    throw new TypeError("Expected credential metadata only.");
  return Object.freeze({ ...credential });
}

function unique(keys: readonly string[]) {
  for (const key of keys) assertKey(key);
  if (new Set(keys).size !== keys.length)
    throw new TypeError("Duplicate SDK key.");
}

export function defineNode<const D extends Definition>(
  definition: D,
): Readonly<D> {
  assertIdentity(definition);
  checkPermissions(definition);
  if (Object.hasOwn(definition, "execute"))
    throw new TypeError("Bind the executor separately with implementNode.");
  if (!definition.ports.length) throw new TypeError("Declare an output port.");
  unique(definition.ports);
  const keys = definition.properties.map((p) => p.key);
  unique(keys);
  const properties = definition.properties.map((p) => {
    if (
      !p.label.trim() ||
      typeof p.default !== "string" ||
      !["select", "integer", "string"].includes(p.type) ||
      p.key === "definitionVersion"
    )
      throw new TypeError("Invalid property.");
    if (
      p.when &&
      (!keys.includes(p.when.key) ||
        p.when.key === p.key ||
        !p.when.values.length)
    )
      throw new TypeError("Invalid display condition.");
    if (
      p.type === "string" &&
      p.expressionMode &&
      !definition.properties.some(
        (other) =>
          other.key === p.expressionMode &&
          other.type === "select" &&
          Object.hasOwn(other.options, "expression"),
      )
    )
      throw new TypeError("Invalid expression mode selector.");
    if (p.type === "select") {
      unique(Object.keys(p.options));
      if (
        !Object.hasOwn(p.options, p.default) ||
        Object.values(p.options).some(
          (label) => typeof label !== "string" || !label.trim(),
        )
      )
        throw new TypeError("Invalid select options.");
    }
    if (
      p.type === "integer" &&
      (!/^\d+$/.test(p.default) || !Number.isSafeInteger(Number(p.default)))
    )
      throw new TypeError("Invalid integer default.");
    return Object.freeze({
      ...p,
      ...(p.type === "select" && { options: Object.freeze({ ...p.options }) }),
      ...(p.when && {
        when: Object.freeze({
          ...p.when,
          values: Object.freeze([...p.when.values]),
        }),
      }),
    });
  });
  const credentials = definition.credentials?.map(defineCredential);
  for (const credential of credentials ?? []) {
    if (
      (credential.oauthAction !== undefined &&
        credential.oauthAction !== definition.type) ||
      (isOAuthAction(definition.type) &&
        credential.oauthAction !== definition.type) ||
      (credential.kind === "googleOAuth" && !credential.oauthAction)
    )
      throw TypeError("OAuth requirements must match the registered action.");
  }
  if (
    isOAuthAction(definition.type) &&
    (!credentials?.length ||
      (definition.type === "notion"
        ? definition.connector !== "notion" || definition.http !== undefined
        : definition.http !== "authenticated"))
  )
    throw TypeError("OAuth actions require their registered transport.");
  if (
    credentials &&
    new Set(credentials.map((c) => c.type)).size !== credentials.length
  )
    throw new TypeError("Duplicate credential.");
  return Object.freeze({
    ...definition,
    properties: Object.freeze(properties),
    ports: Object.freeze([...definition.ports]),
    ...(credentials && { credentials: Object.freeze(credentials) }),
  });
}
