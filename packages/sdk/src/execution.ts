import type { ExecutionInput } from "./contracts";
import type {
  Context,
  DatabaseClient,
  Definition,
  Implementation,
  Results,
} from "./definition";
import type { HttpClient } from "./http";
import { parseParams } from "./parameters";

export interface Integration<D extends Definition> {
  readonly definition: D;
  readonly execute: Implementation<D>;
}

// A registry can hold several implementations with different parameter schemas.
export function implementNode<const D extends Definition>(
  definition: D,
  execute: Implementation<NoInfer<D>>,
) {
  const { type, name, version } = definition;
  const integration = { definition, execute };
  return Object.freeze({
    type,
    name,
    version,
    ...integration,
    run(
      input: ExecutionInput,
      config: Record<string, unknown>,
      http?: HttpClient,
      database?: DatabaseClient,
    ) {
      return runNode(integration, input, config, http, database);
    },
  });
}

function checkValue(value: unknown, depth = 0) {
  if (depth > 12)
    throw new TypeError("Integration output exceeds maximum depth.");
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "string" ||
    Number.isFinite(value)
  )
    return;
  if (Array.isArray(value)) {
    for (const item of value) checkValue(item, depth + 1);
    return;
  }
  if (
    typeof value !== "object" ||
    (Object.getPrototypeOf(value) !== null &&
      Object.getPrototypeOf(value) !== Object.prototype)
  )
    throw new TypeError("Integration output must be JSON.");
  for (const item of Object.values(value)) checkValue(item, depth + 1);
}

export function runNode<D extends Definition>(
  { definition, execute }: Integration<D>,
  input: ExecutionInput,
  config: Record<string, unknown>,
  http?: HttpClient,
  database?: DatabaseClient,
): Results<D> | Promise<Results<D>> {
  const { input: value, inputs, runId, nodeKey, attempt, signal } = input;
  signal?.throwIfAborted();
  if (definition.http && (!http || attempt !== 1))
    throw new Error("HTTP access unavailable.");
  if (
    (definition.connector || definition.database) &&
    (!database || attempt !== 1)
  )
    throw new Error("Database access unavailable.");
  // Project explicitly. A host context may also contain a database handle or a lease.
  const ctx = {
    input: value,
    inputs,
    runId,
    nodeKey,
    attempt,
    signal,
    params: parseParams(definition, config),
    ...(definition.connector && { connector: database }),
    ...(definition.database && { database }),
    ...(definition.http && { http }),
  };
  const validate = (outputs: Results<D>) => {
    signal?.throwIfAborted();
    if (
      !outputs ||
      typeof outputs !== "object" ||
      Array.isArray(outputs) ||
      Object.keys(outputs).length !== definition.ports.length ||
      definition.ports.some((port) => !Object.hasOwn(outputs, port))
    )
      throw new TypeError("Unexpected integration output ports.");
    for (const value of Object.values(outputs)) checkValue(value);
    return outputs;
  };
  const result = execute(ctx as Context<D>);
  return result instanceof Promise ? result.then(validate) : validate(result);
}
