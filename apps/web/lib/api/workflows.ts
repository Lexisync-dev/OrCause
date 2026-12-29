"use server";

import type {
  PlaygroundDraft,
  PlaygroundEntry,
  PlaygroundVersion,
  SavedPlayground,
  SubWorkflowVersion,
  WorkflowHistory,
  WorkflowOrganization,
  WorkflowThumbnail,
} from "@workflow/contracts";
import { request } from "./client";

import { id } from "./id";
export async function listWorkflows() {
  return request<PlaygroundEntry[]>("workflows");
}
export async function listSubWorkflows() {
  return request<SubWorkflowVersion[]>("sub-workflows");
}
export async function loadWorkflow(workflowId: string) {
  return request<SavedPlayground>(`workflows/${id(workflowId)}`);
}
export async function saveWorkflow(
  draft: PlaygroundDraft,
  current?: { id: string; revision: number },
) {
  return current
    ? request<PlaygroundVersion>(`workflows/${id(current.id)}`, "PUT", {
        ...draft,
        revision: current.revision,
      })
    : request<PlaygroundVersion>("workflows", "POST", draft);
}
export async function publishWorkflow(workflowId: string, revision: number) {
  return request<PlaygroundVersion>(
    `workflows/${id(workflowId)}/publish`,
    "POST",
    { revision },
  );
}
export async function versionHistory(workflowId: string) {
  return request<WorkflowHistory>(`workflows/${id(workflowId)}/versions`);
}
export async function versionSnapshot(workflowId: string, versionId: string) {
  return request<SavedPlayground>(
    `workflows/${id(workflowId)}/versions/${id(versionId)}`,
  );
}

export async function manageWorkflow(
  workflowId: string,
  revision: number,
  name: string,
  action: "Rename" | "Duplicate",
) {
  if (action === "Rename")
    return request<PlaygroundVersion>(
      `workflows/${id(workflowId)}/name`,
      "PUT",
      { revision, name },
    );
  if (action !== "Duplicate") throw Error("Unknown workflow action");
  const original = await loadWorkflow(workflowId);
  if ("error" in original) return original;
  if (original.revision !== revision)
    return { error: "Workflow changed. Refresh before duplicating." };
  const { nodes, edges, annotations } = original;
  return saveWorkflow({ name, nodes, edges, annotations });
}

export async function organizeWorkflow(
  workflowId: string,
  body: WorkflowOrganization,
) {
  return request<WorkflowOrganization>(
    `workflows/${id(workflowId)}/organization`,
    "PUT",
    body,
  );
}

export async function dependencies() {
  return request<import("@workflow/contracts").Dependency[]>("dependencies");
}

export async function workflowThumbnails(ids: string[]) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 12)
    throw Error("Invalid thumbnail request.");
  return request<WorkflowThumbnail[]>(
    `workflows/thumbnails?ids=${ids.map(id).join(",")}`,
  );
}
export async function archivedWorkflows() {
  return request<import("@workflow/contracts").ArchivedWorkflow[]>(
    "workflows/archived",
  );
}
export async function changeLibrary(
  change: import("@workflow/contracts").LibraryChange,
) {
  return request<{ changed: number }>("workflows/library", "POST", change);
}
export async function searchWorkspace(
  body: import("@workflow/contracts").SearchRequest,
) {
  return request<import("@workflow/contracts").SearchMatch[]>(
    `search?${new URLSearchParams({ scope: body.scope, term: body.term })}`,
  );
}
