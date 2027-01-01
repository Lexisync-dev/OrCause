import type { CredentialVault } from "@workflow/credentials";
import { validatePostgresTrigger } from "@workflow/node-definitions";
import type { PollContext, PollPage } from "./contracts";
import { databasePage } from "./database-page";

export async function pollPostgres(
  vault: Pick<CredentialVault, "pollPostgres">,
  ctx: PollContext,
): Promise<PollPage> {
  return databasePage(
    ctx,
    ctx.postgres,
    validatePostgresTrigger,
    vault.pollPostgres.bind(vault),
  );
}
