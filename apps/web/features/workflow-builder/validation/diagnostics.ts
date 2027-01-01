import type { CredentialList, PlaygroundGraph } from "@workflow/contracts";
import { isGoogleAction, supportsGoogleAction } from "@workflow/contracts";
import {
  isConnector,
  isSourceKind,
  isTrigger,
  sourceTriggers,
} from "@workflow/node-definitions";
export type Warning = { nodeId: string; message: string };
export function diagnostics(
  graph: PlaygroundGraph,
  vault?: CredentialList,
  targets?: ReadonlyArray<{
    url: string;
    method: string;
    credentialId?: string | null;
  }>,
) {
  const result: Warning[] = [];
  const reachable = new Set<string>();
  const links = new Map<string, string[]>();
  for (const e of graph.edges) {
    const next = links.get(e.source) ?? [];
    next.push(e.target);
    links.set(e.source, next);
  }
  for (const n of graph.nodes) if (isTrigger(n.kind)) reachable.add(n.id);
  for (const id of reachable)
    for (const child of links.get(id) ?? []) reachable.add(child);
  for (const { id, kind, config } of graph.nodes) {
    const warn = (message: string) => result.push({ nodeId: id, message });
    if (!reachable.has(id))
      warn("Unreachable. Connect this branch to a trigger.");
    if (
      kind !== "githubTrigger" &&
      kind !== "github" &&
      !isConnector(kind) &&
      !isSourceKind(kind) &&
      kind !== "mongodbTrigger" &&
      kind !== "mysqlTrigger" &&
      kind !== "postgresTrigger" &&
      kind !== "redis" &&
      kind !== "mongodb" &&
      kind !== "mysql" &&
      kind !== "postgres" &&
      !isGoogleAction(kind) &&
      kind !== "slackSend" &&
      kind !== "httpRequest" &&
      kind !== "webhook" &&
      kind !== "waitForWebhook"
    )
      continue;
    const credential = config.credentialId;
    if (
      credential &&
      vault &&
      (!vault.enabled ||
        !vault.credentials.some(
          (c) =>
            c.id === credential &&
            !c.revokedAt &&
            (kind === "githubTrigger" || kind === "github"
              ? c.kind === "githubPat"
              : isConnector(kind)
                ? c.kind === kind
                : isSourceKind(kind)
                  ? c.kind === sourceTriggers[kind].provider
                  : kind === "redis"
                    ? c.kind === "redis"
                    : kind === "mongodbTrigger" || kind === "mongodb"
                      ? c.kind === "mongodb"
                      : kind === "mysqlTrigger" || kind === "mysql"
                        ? c.kind === "mysql"
                        : kind === "postgres" || kind === "postgresTrigger"
                          ? c.kind === "postgres"
                          : isGoogleAction(kind)
                            ? supportsGoogleAction(c, kind)
                            : kind === "slackSend"
                              ? c.kind === "slackBot"
                              : kind === "httpRequest"
                                ? c.kind === "bearer" || c.kind === "apiKey"
                                : c.kind === "webhook"),
        ))
    )
      warn("Missing or revoked credential. Choose an active replacement.");
    if (
      kind === "httpRequest" &&
      targets &&
      !targets.some(
        (t) =>
          t.url === config.url &&
          t.method === config.method &&
          (t.credentialId ?? "") === (credential ?? ""),
      )
    )
      warn(
        "Choose an approved endpoint and matching credential in HTTP settings.",
      );
  }
  return result;
}
