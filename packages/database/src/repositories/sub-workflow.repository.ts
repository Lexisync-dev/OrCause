import type { Json, RunTransaction } from "@workflow/engine";
import type { DataSource, EntityManager } from "typeorm";
import { WorkflowRunEntity } from "../entities/workflow-run.entity";

const maxDepth = 4;
const maxCalls = 32;
const callable = `v.published AND w.is_playground AND w.archived_at IS NULL
  AND EXISTS (SELECT 1 FROM workflow_nodes m WHERE m.version_id=v.id AND m.kind='manual')`;

// Walk immutable version references in batches, counting each call site.
// The same workflow may appear on separate branches but never in its own ancestry.
export async function checkSubWorkflows(
  manager: EntityManager,
  workspaceId: string,
  workflowId: string,
  versions: string[],
) {
  let pending = versions.map((id) => ({ id, path: [workflowId] }));
  let count = 0;
  for (let depth = 1; pending.length; depth++) {
    count += pending.length;
    if (depth > maxDepth || count > maxCalls)
      return "Use at most four nested levels and 32 sub-workflow calls.";
    const rows: { id: string; workflow: string; children: string[] }[] =
      await manager.query(
        `
      SELECT v.id,w.id AS workflow, ARRAY(
        SELECT n.config->>'versionId' FROM workflow_nodes n
        WHERE n.version_id=v.id AND n.kind='subWorkflow'
      ) AS children FROM workflow_versions v JOIN workflows w ON w.id=v.workflow_id
      WHERE v.id=ANY($1::uuid[]) AND w.workspace_id=$2 AND ${callable}
    `,
        [pending.map((item) => item.id), workspaceId],
      );
    const next: typeof pending = [];
    for (const { id, path } of pending) {
      const row = rows.find((r) => r.id === id);
      if (!row)
        return "Choose an available published version with a Manual trigger in this workspace.";
      if (path.includes(row.workflow))
        return "A sub-workflow cannot call itself or an ancestor.";
      for (const child of row.children)
        next.push({ id: child, path: [...path, row.workflow] });
    }
    pending = next;
  }
}

// Called only while holding the parent's write lock. A replay reads the
// original result, even if the workflow was archived after the child finished.
export async function callChild(
  manager: EntityManager,
  parent: WorkflowRunEntity,
  nodeKey: string,
  versionId: string,
  input: Json,
): ReturnType<NonNullable<RunTransaction<WorkflowRunEntity>["callChild"]>> {
  const previous = await manager.findOneBy(WorkflowRunEntity, {
    parentRunId: parent.id,
    parentNodeKey: nodeKey,
  });
  if (previous) {
    if (previous.versionId !== versionId) return { status: "failed" };
    if (!previous.finishedAt) return { status: "pending", id: previous.id };
    return previous.status === "succeeded" && previous.output
      ? { status: "succeeded", output: previous.output }
      : { status: "failed" };
  }
  // Lock the target against archival, recheck the published pin and bound
  // the actual run ancestry independently of the authoring API.
  const targets = await manager.query(
    `
    WITH RECURSIVE ancestors(id,parent_run_id,workflow_id,depth) AS (
      SELECT r.id,r.parent_run_id,v.workflow_id,1 FROM workflow_runs r
      JOIN workflow_versions v ON v.id=r.version_id WHERE r.id=$1
      UNION ALL
      SELECT r.id,r.parent_run_id,v.workflow_id,a.depth+1 FROM ancestors a
      JOIN workflow_runs r ON r.id=a.parent_run_id JOIN workflow_versions v ON v.id=r.version_id
      WHERE a.depth <= $4
    )
    SELECT v.id FROM workflow_versions v JOIN workflows w ON w.id=v.workflow_id
    JOIN workflows source ON source.workspace_id=w.workspace_id
    JOIN ancestors root ON root.id=$1 AND root.workflow_id=source.id
    JOIN workflow_nodes n ON n.version_id=$2 AND n.node_key=$3 AND n.kind='subWorkflow'
    WHERE v.id=$5 AND v.id::text=n.config->>'versionId' AND ${callable}
    AND NOT EXISTS (SELECT 1 FROM ancestors WHERE workflow_id=w.id OR depth>$4)
    FOR SHARE OF w`,
    [parent.id, parent.versionId, nodeKey, maxDepth, versionId],
  );
  if (!targets.length) return { status: "failed" };
  const child = await manager.save(
    manager.create(WorkflowRunEntity, {
      versionId,
      input,
      useRunInput: true,
      parentRunId: parent.id,
      parentVersionId: parent.versionId,
      parentNodeKey: nodeKey,
    }),
  );
  return { status: "pending", id: child.id };
}

// The database remains the pending list until a worker claims the child.
export async function dispatchPendingChildren(
  db: DataSource,
  send: (id: string) => Promise<void>,
) {
  const rows: { id: string }[] = await db.query(`SELECT id FROM workflow_runs
    WHERE status='queued' AND parent_run_id IS NOT NULL ORDER BY queued_at,id LIMIT 100`);
  await Promise.all(rows.map(({ id }) => send(id)));
}
