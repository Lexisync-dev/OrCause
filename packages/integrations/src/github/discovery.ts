import { validRef, validRepository } from "@workflow/node-definitions";
import { record } from "../core/json";
import { type GitHubAccess, requestGitHub } from "./client";
export function repoPath(repository: string) {
  if (!validRepository(repository)) throw Error("Invalid repository.");
  return `/repos/${repository}`;
}
export async function listGitHub(
  access: GitHubAccess,
  repository: string,
  page: number,
) {
  if (!Number.isInteger(page) || page < 1 || page > 1000)
    throw Error("Invalid page.");
  const path = repository
    ? `${repoPath(repository)}/branches?`
    : "/user/repos?sort=full_name&";
  const { data, headers } = await requestGitHub(
    access,
    `${path}per_page=30&page=${page}`,
  );
  if (!Array.isArray(data)) throw Error("Invalid list.");
  const items: string[] = [];
  for (const item of data) {
    const name = record(item)[repository ? "name" : "full_name"];
    if (
      typeof name === "string" &&
      (repository ? validRef(name) : validRepository(name))
    )
      items.push(name);
  }
  return {
    items,
    next:
      page < 1000 && headers.get("link")?.includes('rel="next"')
        ? page + 1
        : null,
  };
}
