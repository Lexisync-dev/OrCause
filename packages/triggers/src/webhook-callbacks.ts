import type { CredentialVault } from "@workflow/credentials";
import { LOCAL_WORKSPACE_ID } from "@workflow/database";
import type { DataSource } from "typeorm";
import { type Delivery, eventInput, WebhookError } from "./event";

// The same run lock serializes callback delivery, worker claims and cancellation.
// A receipt only advances the deadline. Only a leased worker can resume the run.
export async function receiveCallback(
  db: DataSource,
  vault: CredentialVault,
  id: string,
  delivery: Delivery,
) {
  const denied = () => new WebhookError(401, "Webhook authentication failed.");
  const closed = () =>
    new WebhookError(410, "This callback is no longer active.");
  if (delivery.method !== "POST") throw new WebhookError(405, "Use POST.");
  if (delivery.secret.length < 32 || delivery.secret.length > 4096)
    throw denied();
  return db.transaction(async (manager) => {
    const [target]: { credentialId: string; active: boolean }[] =
      await manager.query(
        `
      SELECT n.config->>'credentialId' AS "credentialId",
        (r.status='waiting' AND r.wait_node=c.node_key AND r.resume_at=c.expires_at
          AND c.received_at IS NULL) AS active
      FROM workflow_run_callbacks c
      JOIN workflow_runs r ON r.id=c.run_id AND r.version_id=c.version_id
      JOIN workflow_nodes n ON n.version_id=c.version_id AND n.node_key=c.node_key
      JOIN workflow_versions v ON v.id=c.version_id
      JOIN workflows w ON w.id=v.workflow_id
      WHERE c.id=$1 AND n.kind='waitForWebhook' AND w.workspace_id=$2
        AND w.is_playground AND w.archived_at IS NULL
      FOR UPDATE OF r`,
        [id, LOCAL_WORKSPACE_ID],
      );
    if (!target) throw new WebhookError(404, "Callback not found.");
    if (
      !(await vault.verifyWebhook(
        manager,
        target.credentialId,
        delivery.secret,
      ))
    )
      throw denied();
    if (!target.active) throw closed();
    // Apply the existing ingress size, JSON and secret-reflection rules. Store only the body.
    const { body } = eventInput(delivery, true);
    const accepted = await manager.query(
      `
      WITH receipt AS (
        UPDATE workflow_run_callbacks c SET received_at=t.at, body=$2::jsonb
        FROM (SELECT clock_timestamp() AS at) t
        WHERE c.id=$1 AND c.received_at IS NULL AND c.expires_at>t.at
        RETURNING c.run_id,c.received_at
      ), ready AS (
        UPDATE workflow_runs r SET resume_at=receipt.received_at
        FROM receipt WHERE r.id=receipt.run_id RETURNING r.id
      ) SELECT id FROM ready`,
      [id, JSON.stringify(body)],
    );
    if (!accepted.length) throw closed();
    return { accepted: true };
  });
}
