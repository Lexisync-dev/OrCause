import {
  acceptsActionCredential,
  type CredentialKind,
  isConnector,
  isOAuthAction,
} from "@workflow/contracts";
import type { CredentialEntity } from "@workflow/database";
import type { DataSource } from "typeorm";
import { Keyring } from "./keyring";
import { executionSecret } from "./oauth-tokens";

interface LeasedNode {
  runId: string;
  workerToken: string;
  nodeKey: string;
  // Both kinds are constants provided by the trusted handler.
  nodeKind: string;
  credentialKind: Exclude<CredentialKind, "webhook">;
  credentialId?: string;
}

export function createCredentialResolver(
  db: DataSource,
  config = process.env.WORKFLOW_CREDENTIAL_KEYS,
) {
  const keys = config ? new Keyring(config) : null;
  return async function withNodeCredential(
    node: LeasedNode,
    consume: (secret: string, account: string) => Promise<void>,
  ): Promise<void> {
    try {
      if (!keys) throw new Error();
      const lookup = () =>
        db.query<CredentialEntity[]>(
          `
 SELECT c.id,c.workspace_id AS "workspaceId",c.kind,c.revision,c.oauth,c.key_id AS "keyId",c.ciphertext
 FROM workflow_runs r
 JOIN workflow_versions v ON v.id=r.version_id AND v.published
 JOIN workflows w ON w.id=v.workflow_id
 JOIN workflow_nodes n ON n.version_id=v.id AND n.node_key=$3 AND n.kind=$4
 JOIN credentials c ON c.workspace_id=w.workspace_id AND c.id::text=n.config->>'credentialId'
 WHERE r.id=$1 AND r.worker_token=$2 AND r.status='running' AND r.lease_until>clock_timestamp()
 AND c.kind=$5 AND c.revoked_at IS NULL AND ($6::uuid IS NULL OR c.id=$6)
 `,
          [
            node.runId,
            node.workerToken,
            node.nodeKey,
            node.nodeKind,
            node.credentialKind,
            node.credentialId ?? null,
          ],
        );
      const [row] = await lookup();
      if (
        (isConnector(node.credentialKind) ||
          node.credentialKind === "postgres" ||
          node.credentialKind === "redis" ||
          node.credentialKind === "mongodb" ||
          node.credentialKind === "mysql") &&
        node.nodeKind !== node.credentialKind
      )
        throw new Error();
      if (!row) throw new Error();
      if (
        isOAuthAction(node.nodeKind)
          ? !acceptsActionCredential(node.nodeKind, row)
          : !!row.oauth ||
            row.kind === "microsoftOAuth" ||
            row.kind === "googleOAuth"
      )
        throw Error("Wrong action credential.");
      const token = await executionSecret(db, keys, row);
      if (row.oauth) {
        // A worker can lose its lease while waiting for a token rotation.
        const [current] = await lookup();
        if (
          !current ||
          current.id !== row.id ||
          current.revision !== row.revision
        )
          throw new Error();
      }
      await consume(token, row.oauth?.account ?? "");
    } catch {
      // Driver exceptions and provider errors can contain sensitive request data.
      throw new Error("Credential operation failed");
    }
  };
}
