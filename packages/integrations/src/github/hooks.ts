import { githubEvents } from "@workflow/node-definitions";
import { record } from "../core/json";
import { type GitHubAccess, requestGitHub } from "./client";
import { repoPath } from "./discovery";

interface DesiredHook {
  repository: string;
  event: string;
  url: string;
  secret: string;
  remove: boolean;
  remoteId: string | null;
}
function hookId(value: unknown) {
  const { id } = record(value);
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0)
    throw Error("Invalid hook identity.");
  return String(id);
}
// A timed-out POST can still create a hook. Reconcile by the private,
// per-subscription URL before issuing another write.
export async function reconcileGithubHook(
  access: GitHubAccess,
  hook: DesiredHook,
) {
  const path = `${repoPath(hook.repository)}/hooks`;
  const url = new URL(hook.url);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    hook.event === "issue_updates" ||
    !Object.hasOwn(githubEvents, hook.event) ||
    !hook.secret
  )
    throw Error("Invalid hook configuration.");
  const settings = {
    active: true,
    events: [hook.event],
    config: {
      url: hook.url,
      content_type: "json",
      insecure_ssl: "0",
      secret: hook.secret,
    },
  };
  for (let page = 1; page <= 10; page++) {
    const { data, headers } = await requestGitHub(
      access,
      `${path}?per_page=100&page=${page}`,
    );
    if (!Array.isArray(data)) throw Error("Invalid hook list.");
    for (const entry of data) {
      const row = record(entry);
      if (row.name !== "web" || record(row.config).url !== hook.url) continue;
      const id = hookId(row);
      if (hook.remoteId && hook.remoteId !== id)
        throw Error("Hook identity changed.");
      if (hook.remove) {
        await requestGitHub(access, `${path}/${id}`, undefined, "DELETE");
        return null;
      }
      const config = record(row.config);
      if (
        !hook.remoteId ||
        !row.active ||
        config.content_type !== "json" ||
        String(config.insecure_ssl) !== "0" ||
        !Array.isArray(row.events) ||
        row.events.length !== 1 ||
        row.events[0] !== hook.event
      )
        await requestGitHub(access, `${path}/${id}`, settings, "PATCH");
      return id;
    }
    if (!headers.get("link")?.includes('rel="next"')) {
      if (hook.remove) return null;
      return hookId(
        (await requestGitHub(access, path, { name: "web", ...settings })).data,
      );
    }
  }
  throw Error("Incomplete hook discovery.");
}
