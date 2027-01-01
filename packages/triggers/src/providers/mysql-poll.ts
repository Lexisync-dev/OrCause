import type { CredentialVault } from "@workflow/credentials";
import { validateMysqlTrigger } from "@workflow/node-definitions";
import type { PollContext, PollPage } from "./contracts";
import { databasePage } from "./database-page";

export async function pollMysql(
  vault: Pick<CredentialVault, "pollMysql">,
  ctx: PollContext,
): Promise<PollPage> {
  return databasePage(
    ctx,
    ctx.mysql,
    validateMysqlTrigger,
    vault.pollMysql.bind(vault),
  );
}
