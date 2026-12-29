import type { Dependency } from "@workflow/contracts";

export function nodeLink(
  row: Pick<Dependency, "workflowId" | "node" | "version" | "latest">,
) {
  const params = new URLSearchParams({
    workflow: row.workflowId,
    version: String(row.version),
    node: row.node,
  });
  return (row.latest ? "/builder?" : "/versions?") + params;
}
export function reference(row: Dependency) {
  if (row.sourceId)
    return {
      id: row.sourceId,
      name: row.source ?? "Source workflow",
      kind: "Workflow",
    };
  if (row.credentialId)
    return {
      id: row.credentialId,
      name: row.credential ?? "Credential",
      kind: "Credential",
    };
  if (row.broken)
    return {
      id: "",
      name:
        row.kind === "errorTrigger" || row.kind === "subWorkflow"
          ? "Missing workflow"
          : "Missing credential",
      kind: "Unavailable",
    };
  return null;
}
export function traceImpact(rows: Dependency[], id: string) {
  const incoming = new Map<string, Dependency[]>();
  for (const row of rows) {
    const key = row.sourceId ?? row.credentialId;
    if (!key) continue;
    const group = incoming.get(key) ?? [];
    group.push(row);
    incoming.set(key, group);
  }
  const queue = [id],
    visited = new Set(queue),
    impacted = new Set<Dependency>();
  for (const next of queue) {
    for (const row of incoming.get(next) ?? []) {
      impacted.add(row);
      if (!visited.has(row.workflowId)) {
        visited.add(row.workflowId);
        queue.push(row.workflowId);
      }
    }
  }
  return impacted;
}

export function layoutReferences(rows: Dependency[]) {
  const grouped = new Map<
    string,
    { name: string; kind: string; ys: number[]; trace: string; broken: boolean }
  >();
  const nodes = rows.map((row, i) => {
    const y = i * 94;
    const owner = `workflow-${row.workflowId}`;
    const resource = reference(row);
    const target = resource
      ? `target-${resource.id || `missing-${i}`}`
      : undefined;
    function add(
      id: string,
      name: string,
      kind: string,
      trace: string,
      broken: boolean,
    ) {
      const item = grouped.get(id) ?? { name, kind, ys: [], trace, broken };
      item.ys.push(y);
      item.broken ||= broken;
      grouped.set(id, item);
    }
    add(owner, row.workflow, "Workflow", row.workflowId, false);
    if (target && resource)
      add(target, resource.name, resource.kind, resource.id, row.broken);
    return { id: `binding-${i}`, row, y, owner, target };
  });
  const last = new Map<boolean, number>();
  const columns = Array.from(grouped, ([id, g]) => ({
    ...g,
    id,
    owner: id.startsWith("workflow-"),
    center: g.ys.reduce((a, b) => a + b, 0) / g.ys.length,
  }))
    .sort((a, b) => a.center - b.center)
    .map((item) => {
      const y = Math.max(item.center, (last.get(item.owner) ?? -94) + 86);
      last.set(item.owner, y);
      return { ...item, y };
    });
  return { nodes, columns };
}
