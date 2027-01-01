import type { ConnectorKind, JsonObject } from "@workflow/contracts";
import type { Driver } from "./core/connector";
import { discord } from "./discord/client";
import { kafka } from "./kafka/client";
import { notion } from "./notion/client";
import { rabbitmq } from "./rabbitmq/client";
import { s3 } from "./s3/client";
import { telegram } from "./telegram/client";

const drivers: Record<ConnectorKind, Driver> = {
  rabbitmq,
  notion,
  telegram,
  discord,
  s3,
  kafka,
};
export function validateConnection(kind: ConnectorKind, secret: string) {
  drivers[kind].validate(secret);
}
export async function testConnection(kind: ConnectorKind, secret: string) {
  await drivers[kind].test(secret, AbortSignal.timeout(8000));
  return { connected: true };
}
export async function runConnector(
  kind: ConnectorKind,
  secret: string,
  op: string,
  args: JsonObject,
  signal?: AbortSignal,
) {
  const abort = AbortSignal.any([
    AbortSignal.timeout(10000),
    ...(signal ? [signal] : []),
  ]);
  abort.throwIfAborted();
  try {
    const result = await drivers[kind].run(secret, op, args, abort);
    abort.throwIfAborted();
    if (Buffer.byteLength(JSON.stringify(result)) > 60000) throw Error();
    return result;
  } catch {
    throw Error("Connector operation failed.");
  }
}
