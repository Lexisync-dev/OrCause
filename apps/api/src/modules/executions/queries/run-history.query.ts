import { NotFoundException } from "@nestjs/common";
import type {
  ExecutionFilters,
  ExecutionTrigger,
  NodeHistory,
  RunDetail,
  RunPage,
  RunSummary,
  WorkspaceRunPage,
} from "@workflow/contracts";
import { executionTriggers } from "@workflow/contracts";
import {
  LoopBatchEntity,
  localPlayground,
  NodeAttemptEntity,
  readGraph,
  reusedAttempts,
  WorkflowEntity,
  WorkflowRunApprovalEntity,
  WorkflowRunEntity,
} from "@workflow/database";
import { DirectedGraph } from "@workflow/graph";
import {
  isTrigger,
  joinPlan,
  object,
  outputPorts,
} from "@workflow/node-definitions";
import type { EntityManager } from "typeorm";

import { resolveTriggerInput } from "../../workflows/workflow.validation";
import {
  approvalReview,
  runLineage,
  waitingCheckpoints,
} from "../execution.mapper";
import { findRetryableNodeKey } from "./retryable-node.query";

function mapRunSummary(
  run: WorkflowRunEntity,
  checkpoints: Parameters<typeof runLineage>[1],
): RunSummary {
  return {
    id: run.id,
    ...(run.errorOf ? { errorOf: run.errorOf } : {}),
    rerunOf: run.rerunOf,
    retryOf: run.retryOf,
    retryNode: run.retryNode,
    versionNo: run.version.versionNo,
    status: run.status,
    ...runLineage(run, checkpoints),
    queuedAt: run.queuedAt.toISOString(),
    startedAt: run.startedAt?.toISOString() ?? null,
    finishedAt: run.finishedAt?.toISOString() ?? null,
  };
}

function runRows(manager: EntityManager) {
  return manager
    .createQueryBuilder(WorkflowRunEntity, "r")
    .innerJoin("r.version", "v")
    .select([
      "r.id",
      "r.errorOf",
      "r.rerunOf",
      "r.retryOf",
      "r.retryNode",
      "r.status",
      "r.resumeAt",
      "r.waitNode",
      "r.waitingForRunId",
      "r.parentRunId",
      "r.parentVersionId",
      "r.parentNodeKey",
      "r.breakpoints",
      "r.debugPolicy",
      "r.queuedAt",
      "r.startedAt",
      "r.finishedAt",
      "v.id",
      "v.versionNo",
    ]);
}

export async function listWorkspaceRuns(
  manager: EntityManager,
  filters: ExecutionFilters,
): Promise<WorkspaceRunPage> {
  const { workflowId, status, from, until, before, trigger, sort } = filters;
  const ascending = filters.direction === "asc";
  const direction = ascending ? "ASC" : "DESC";
  // Only fixed expressions reach ORDER BY. Keep unfinished runs last and use
  // the same expression on both sides of the PostgreSQL keyset comparison.
  function orderKey(run: string, workflow: string) {
    switch (sort) {
      case "workflow":
        return `lower(${workflow}.name)`;
      case "duration":
        return `coalesce(extract(epoch from ${run}.finished_at - ${run}.queued_at), '${ascending ? "Infinity" : "-1"}'::numeric)`;
      case "status":
        return `CAST(${run}.status AS text)`;
      default:
        return `${run}.queued_at`;
    }
  }
  const key = orderKey("r", "w");
  // Use the immutable version that ran, even after a new draft changes trigger.
  const origin =
    "(SELECT n.kind FROM workflow_nodes n WHERE n.version_id=v.id AND n.kind IN (:...kinds) ORDER BY n.node_key LIMIT 1)";
  const query = runRows(manager)
    .innerJoin("v.workflow", "w")
    .addSelect(["w.id", "w.name"])
    .addSelect(origin, "run_trigger")
    .setParameter("kinds", executionTriggers)
    .where(
      "w.workspace_id=:workspace AND w.is_playground AND w.archived_at IS NULL",
      { workspace: localPlayground.workspaceId },
    );
  if (filters.search?.trim())
    query.andWhere(
      "(strpos(lower(w.name), lower(:search)) > 0 OR strpos(CAST(r.id AS text), lower(:search)) > 0)",
      { search: filters.search.trim() },
    );
  if (filters.nodeKind || filters.nodeKey || filters.attempt) {
    const checks = ["a.run_id=r.id", "a.finished_at IS NOT NULL"];
    if (filters.nodeKind) checks.push("n.kind=:nodeKind");
    if (filters.nodeKey) checks.push("a.node_key=:nodeKey");
    if (filters.attempt === "retry") checks.push("a.attempt>1");
    if (filters.attempt === "failed") checks.push("a.status='failed'");
    query.andWhere(
      `EXISTS (SELECT 1 FROM node_attempts a JOIN workflow_nodes n ON n.version_id=a.version_id AND n.node_key=a.node_key WHERE ${checks.join(" AND ")})`,
      { nodeKind: filters.nodeKind, nodeKey: filters.nodeKey },
    );
  }
  if (workflowId) query.andWhere("w.id=:workflowId", { workflowId });
  if (trigger) query.andWhere(`${origin}=:trigger`, { trigger });
  if (status === "active") query.andWhere("r.finished_at IS NULL");
  else if (status === "finished") query.andWhere("r.finished_at IS NOT NULL");
  else if (status) query.andWhere("r.status=:status", { status });
  if (from) query.andWhere("r.queued_at>=:from", { from });
  if (until) query.andWhere("r.queued_at<:until", { until });
  if (before)
    query.andWhere(
      `(${key},r.id)${ascending ? ">" : "<"}(SELECT ${orderKey("older", "ow")},older.id FROM workflow_runs older
     JOIN workflow_versions ov ON ov.id=older.version_id JOIN workflows ow ON ow.id=ov.workflow_id
     WHERE older.id=:before AND ow.workspace_id=:workspace AND ow.is_playground AND ow.archived_at IS NULL)`,
      { before },
    );
  const { entities: page, raw } = await query
    .orderBy(key, direction)
    .addOrderBy("r.id", direction)
    .limit(31)
    .getRawAndEntities<{ run_trigger: ExecutionTrigger | null }>();
  const checkpoints = await waitingCheckpoints(manager, page);
  return {
    runs: page.slice(0, 30).map((run, index) => ({
      trigger: raw[index].run_trigger,
      ...mapRunSummary(run, checkpoints),
      workflowId: run.version.workflow.id,
      workflowName: run.version.workflow.name,
      versionId: run.version.id,
    })),
    next: page.length > 30 ? page[29].id : null,
  };
}

export async function listRunHistory(
  manager: EntityManager,
  workflowId: string,
  before?: string,
): Promise<RunPage> {
  if (
    !(await manager.existsBy(WorkflowEntity, {
      id: workflowId,
      ...localPlayground,
    }))
  )
    throw new NotFoundException("Workflow not found.");
  const query = runRows(manager)
    .where("v.workflow_id = :workflowId", { workflowId })
    .orderBy("r.queued_at", "DESC")
    .addOrderBy("r.id", "DESC")
    .limit(21);
  // Compare the original timestamps in PostgreSQL to retain microsecond precision.
  if (before)
    query.andWhere(
      `(r.queued_at,r.id) < (
 SELECT older.queued_at,older.id FROM workflow_runs older
 JOIN workflow_versions ov ON ov.id=older.version_id
 WHERE older.id=:before AND ov.workflow_id=:workflowId)`,
      { before },
    );
  const page = await query.getMany();
  const checkpoints = await waitingCheckpoints(manager, page);
  return {
    runs: page.slice(0, 20).map((run) => mapRunSummary(run, checkpoints)),
    next: page.length > 20 ? page[19].id : null,
  };
}

export async function inspectRun(
  manager: EntityManager,
  workflowId: string,
  runId: string,
): Promise<RunDetail> {
  const run = await manager.findOne(WorkflowRunEntity, {
    where: {
      id: runId,
      version: { workflow: { ...localPlayground, id: workflowId } },
    },
    relations: { version: true },
  });
  if (!run) throw new NotFoundException("Run not found.");
  const graph = await readGraph(manager, run.versionId);
  const input = resolveTriggerInput(
    run,
    graph.nodes.find((n) => isTrigger(n.kind))?.config.json,
  );
  const attempts = await manager.find(NodeAttemptEntity, {
    where: { runId },
    order: { attempt: "ASC" },
  });
  attempts.push(...(await reusedAttempts(manager, run)));
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const order = new DirectedGraph(
    [...byId.keys()],
    graph.edges,
  ).topologicalSort();
  const incoming = new Map<string, NodeHistory["inputs"]>();
  // Published graphs are immutable. Follow the same active ports and source
  // order as ExecutionPlan, including runs saved before the inspector existed.
  const progress = new Map<string, { completed: number; processed: number }>();
  if (graph.nodes.some((node) => node.kind === "loopOverItems")) {
    const batches = await manager
      .getRepository(LoopBatchEntity)
      .createQueryBuilder("b")
      .select("b.node_key", "key")
      .addSelect("COUNT(*)::int", "completed")
      .addSelect("SUM(jsonb_array_length(b.items))::int", "processed")
      .where("b.run_id = :runId", { runId })
      .groupBy("b.node_key")
      .getRawMany<{ key: string; completed: number; processed: number }>();
    for (const row of batches) progress.set(row.key, row);
  }
  const children = new Map<string, NodeHistory["child"]>();
  if (graph.nodes.some((n) => n.kind === "subWorkflow")) {
    const rows = await manager.find(WorkflowRunEntity, {
      where: { parentRunId: runId, version: { workflow: localPlayground } },
      relations: { version: true },
      select: {
        id: true,
        parentNodeKey: true,
        versionId: true,
        status: true,
        version: { workflowId: true },
      },
    });
    for (const row of rows)
      if (row.parentNodeKey)
        children.set(row.parentNodeKey, {
          runId: row.id,
          workflowId: row.version.workflowId,
          versionId: row.versionId,
          status: row.status,
        });
  }
  const approvals = new Map<string, NonNullable<NodeHistory["approval"]>>();
  if (graph.nodes.some((n) => n.kind === "humanApproval")) {
    for (const row of await manager.findBy(WorkflowRunApprovalEntity, {
      runId,
    }))
      approvals.set(row.nodeKey, approvalReview(row));
  }
  const nodes = order.map((nodeId) => {
    const node = byId.get(nodeId);
    if (!node) throw new Error("Missing published node.");
    const history = attempts.filter((a) => a.nodeKey === nodeId);
    const inputs: NodeHistory["inputs"] =
      history.length || (run.status === "waiting" && run.waitNode === nodeId)
        ? (incoming.get(nodeId) ?? [])
        : [];
    if (history.length && isTrigger(node.kind)) {
      inputs.push({
        source: null,
        sourcePort: "trigger",
        value: input,
      });
    }
    const output = history.find((a) => a.status === "succeeded")?.output;
    if (output)
      for (const edge of graph.edges) {
        if (edge.source !== nodeId || !Object.hasOwn(output, edge.sourcePort))
          continue;
        const values = incoming.get(edge.target) ?? [];
        values.push({
          source: nodeId,
          sourcePort: edge.sourcePort,
          ...(edge.targetPort ? { targetPort: edge.targetPort } : {}),
          value: output[edge.sourcePort],
        });
        incoming.set(edge.target, values);
      }
    const loopInput = inputs[0]?.value;
    const loopSize =
      node.kind === "loopOverItems" &&
      object(loopInput) &&
      Array.isArray(loopInput.items) &&
      loopInput.count === loopInput.items.length
        ? loopInput.count
        : undefined;
    const batches = progress.get(nodeId);
    const total = loopSize
      ? Math.ceil(loopSize / Number(node.config.batchSize))
      : 0;
    const counts =
      object(output?.out) &&
      typeof output.out.count === "number" &&
      object(inputs[0]?.value) &&
      typeof inputs[0].value.count === "number"
        ? { input: inputs[0].value.count, output: output.out.count }
        : undefined;
    return {
      id: nodeId,
      ...(approvals.has(nodeId) ? { approval: approvals.get(nodeId) } : {}),
      ...(children.has(nodeId) ? { child: children.get(nodeId) } : {}),
      reusedFrom: history.find((a) => a.runId !== runId)?.runId ?? null,
      label: node.label,
      kind: node.kind,
      ...(node.kind === "join" &&
      output &&
      !history.some((a) => a.status === "succeeded" && a.errorMessage)
        ? {
            joinCounts: joinPlan(
              node.config,
              inputs.map((i) => ({
                port: i.targetPort ?? "in",
                value: i.value,
              })),
            ).counts,
          }
        : {}),
      ...(loopSize !== undefined
        ? {
            loopProgress: {
              items: loopSize,
              total,
              processed: output ? loopSize : (batches?.processed ?? 0),
              completed: output ? total : (batches?.completed ?? 0),
            },
          }
        : {}),
      ...(counts && node.kind === "append"
        ? { appendCounts: { collections: inputs.length, items: counts.output } }
        : {}),
      ...(counts &&
      (["aggregate", "groupBy", "flatten"].includes(node.kind) ||
        (["text", "dateTime"].includes(node.kind) &&
          node.config.scope === "collection"))
        ? { summaryCounts: counts }
        : {}),
      ...(counts && ["filter", "limit", "removeDuplicates"].includes(node.kind)
        ? {
            itemCounts: {
              matched: counts.output,
              excluded: counts.input - counts.output,
            },
          }
        : {}),
      ...(node.kind === "switch" && output
        ? {
            matchedPorts: outputPorts(node.kind, node.config)
              .filter((p) => Object.hasOwn(output, p.id))
              .map(({ id, label }) => ({ id, label })),
          }
        : {}),
      inputs,
      attempts: history.map((a) => ({
        attempt: a.attempt,
        status: a.status,
        startedAt: a.startedAt.toISOString(),
        finishedAt: a.finishedAt?.toISOString() ?? null,
        errorMessage: a.errorMessage,
        output: a.output,
      })),
    };
  });
  return {
    ...mapRunSummary(run, await waitingCheckpoints(manager, [run])),
    versionId: run.versionId,
    input,
    failedNode: await findRetryableNodeKey(manager, run),
    errorMessage: run.errorMessage,
    nodes,
  };
}
