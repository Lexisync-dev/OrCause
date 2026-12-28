import type { WorkspaceNotice } from "@workflow/contracts";
import { nodeLink } from "../dependencies/impact";
export function destination(n: WorkspaceNotice) {
  if (n.workflowId && n.run)
    return `/executions?${new URLSearchParams({ run: n.run, owner: n.workflowId })}`;
  if (n.workflowId && n.node && n.version)
    return nodeLink({
      workflowId: n.workflowId,
      node: n.node,
      version: n.version,
      latest: !!n.latest,
    });
  return "/credentials";
}
export function grouped(items: WorkspaceNotice[], zone: string) {
  const date = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeZone: zone || undefined,
  });
  const days = new Map<string, WorkspaceNotice[]>();
  for (const n of items) {
    const day = date.format(new Date(n.at));
    const group = days.get(day) ?? [];
    group.push(n);
    days.set(day, group);
  }
  return [...days].flatMap(([day, rows]) =>
    (["error", "warning", "info"] as const)
      .map((severity) => ({
        day,
        severity,
        rows: rows.filter((n) => n.severity === severity),
      }))
      .filter((group) => group.rows.length),
  );
}
