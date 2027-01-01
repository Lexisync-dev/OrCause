import { createHash } from "node:crypto";
import type { CredentialVault } from "@workflow/credentials";
import type { PollContext, PollPage } from "./contracts";

type ReadPage = CredentialVault["pollPostgres"];
export async function databasePage(
  ctx: PollContext,
  config: Readonly<Record<string, string>> | undefined,
  validate: (config: Record<string, string>) => void,
  read: ReadPage,
): Promise<PollPage> {
  if (
    !config ||
    config.credentialId !== ctx.credentialId ||
    config.event !== ctx.event
  )
    throw Error("Mismatched subscription.");
  validate(config);
  const { schema, table, event, start, key, timestamp } = config;
  const last = ctx.cursor === null ? null : JSON.parse(ctx.cursor);
  if (
    ctx.cursor !== null &&
    (last?.v !== 1 ||
      !Array.isArray(last.position) ||
      !last.position.every((x: unknown) => typeof x === "string"))
  )
    throw Error("Invalid cursor.");
  const page = await read(
    ctx.credentialId,
    { schema, table, event, start, key, timestamp },
    last?.position ?? null,
    ctx.signal,
  );
  if (last && last.origin !== page.origin)
    throw Error("Polling source changed.");
  const position = page.records.at(-1)?.position ?? last?.position ?? [];
  return {
    cursor: JSON.stringify({ v: 1, origin: page.origin, position }),
    hasMore: page.hasMore,
    events: page.baseline
      ? []
      : page.records.map((record) => ({
          id: createHash("sha256")
            .update(JSON.stringify([page.origin, record.position]))
            .digest("hex"),
          type: event,
          body: { schema, table, row: record.row },
        })),
  };
}
