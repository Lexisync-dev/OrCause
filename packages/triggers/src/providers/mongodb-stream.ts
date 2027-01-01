import { type CredentialVault, MongoHistoryLost } from "@workflow/credentials";
import {
  mongoChangeFilter,
  validateMongodbTrigger,
} from "@workflow/node-definitions";
import { StreamCheckpointError, type StreamContext } from "./contracts";
import { mongodbEvents } from "./mongodb-events";

export function watchSource(config: Record<string, string>) {
  validateMongodbTrigger(config);
  return {
    event: config.event,
    collection: config.collection,
    filter: mongoChangeFilter(config),
  };
}
export async function streamMongodb(
  vault: Pick<CredentialVault, "mongodbStream">,
  ctx: StreamContext,
) {
  const { config, credentialId, cursor, event, signal } = ctx;
  if (config.credentialId !== credentialId || config.event !== event || !cursor)
    throw new StreamCheckpointError();
  try {
    const batch = await vault.mongodbStream(
      credentialId,
      watchSource(config),
      cursor,
      signal,
    );
    return mongodbEvents(event, batch);
  } catch (error) {
    if (error instanceof MongoHistoryLost) throw new StreamCheckpointError();
    throw Error("MongoDB stream unavailable.");
  }
}
