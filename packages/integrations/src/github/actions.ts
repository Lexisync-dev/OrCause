import { githubFailures, isGithubFailure } from "@workflow/errors";
import { validRef } from "@workflow/node-definitions";
import type { HttpClient, Json } from "@workflow/sdk";
import { record } from "../core/json";
import { type GitHubAccess, requestGitHub } from "./client";
import { repoPath } from "./discovery";
import { nextPage } from "./limits";

function summary(item: unknown): Json {
  const data = record(item);
  if (!Number.isSafeInteger(data.id) || typeof data.html_url !== "string")
    throw Error("Missing GitHub receipt.");
  const result: Record<string, Json> = {
    id: Number(data.id),
    url: data.html_url,
  };
  for (const key of [
    "number",
    "state",
    "title",
    "created_at",
    "updated_at",
    "merged",
  ]) {
    const v = data[key];
    if (
      typeof v === "string" ||
      typeof v === "number" ||
      typeof v === "boolean"
    )
      result[key] = v;
  }
  return result;
}
export async function githubAction(
  access: GitHubAccess,
  params: Record<string, Json>,
): Promise<Json> {
  const { repository, operation, number, title, value, page } = params;
  const base = repoPath(String(repository));
  const pulls = `${base}/pulls`;
  const issues = `${base}/issues`;
  if (
    (operation === "getPull" ||
      operation === "commentPull" ||
      operation === "getIssue" ||
      operation === "commentIssue") &&
    !/^[1-9]\d{0,9}$/.test(String(number))
  )
    throw Error("Invalid number.");
  switch (operation) {
    case "getRepository":
    case "getBranch":
    case "getCommit":
    case "listBranches":
    case "listCommits":
      return repositoryAction(
        access,
        base,
        operation,
        String(params.branch ?? ""),
        Number(page),
      );
    case "createPull":
      return summary(
        (
          await requestGitHub(access, pulls, {
            title: String(title),
            body: String(value),
            head: String(params.branch),
            base: String(params.base),
          })
        ).data,
      );
    case "getPull":
      return summary((await requestGitHub(access, `${pulls}/${number}`)).data);
    case "createIssue":
      return summary(
        (
          await requestGitHub(access, issues, {
            title: String(title),
            body: String(value),
          })
        ).data,
      );
    case "getIssue": {
      const { data } = await requestGitHub(access, `${issues}/${number}`);
      if (record(data).pull_request) throw Error("Expected issue.");
      return summary(data);
    }
    // GitHub exposes PR conversation comments through issue comments.
    case "commentPull":
    case "commentIssue":
      return summary(
        (
          await requestGitHub(access, `${issues}/${number}/comments`, {
            body: String(value),
          })
        ).data,
      );
    case "listPulls":
    case "listIssues": {
      if (!Number.isInteger(page) || Number(page) < 1 || Number(page) > 1000)
        throw Error("Invalid page.");
      const { data, headers } = await requestGitHub(
        access,
        `${operation === "listPulls" ? pulls : issues}?state=open&per_page=30&page=${page}`,
      );
      if (!Array.isArray(data)) throw Error("Expected issue list.");
      return {
        items: data.filter((i) => !record(i).pull_request).map(summary),
        nextPage: nextPage(headers, Number(page)),
      };
    }
    default:
      throw Error("Unsupported GitHub operation.");
  }
}
export function githubDelivery(
  credentialId: string,
  authorize: (send: (token: string) => Promise<void>) => Promise<void>,
  signal?: AbortSignal,
  transport?: GitHubAccess["transport"],
): HttpClient {
  let used = false;
  return {
    async request(params) {
      if (
        used ||
        !params ||
        typeof params !== "object" ||
        Array.isArray(params)
      )
        throw Error("Invalid GitHub request.");
      used = true;
      let result: Json | undefined;
      let failure = githubFailures.auth;
      try {
        await authorize(async (token) => {
          try {
            result = await githubAction(
              { token, credentialId, signal, transport },
              params,
            );
          } catch (error) {
            failure = isGithubFailure(error) ? error : githubFailures.failed;
            throw failure;
          }
        });
      } catch {
        throw failure;
      }
      if (result === undefined) throw Error("Missing GitHub receipt.");
      return { status: 200, body: result };
    },
  };
}
function branchSummary(raw: unknown): Json {
  const branch = record(raw),
    sha = record(branch.commit).sha;
  if (typeof branch.name !== "string" || typeof sha !== "string")
    throw Error("Invalid branch.");
  return { name: branch.name, sha, protected: branch.protected === true };
}
function commitSummary(raw: unknown): Json {
  const item = record(raw),
    commit = record(item.commit);
  if (
    typeof item.sha !== "string" ||
    typeof commit.message !== "string" ||
    typeof item.html_url !== "string"
  )
    throw Error("Invalid commit.");
  return {
    sha: item.sha,
    url: item.html_url,
    subject: commit.message.split("\n")[0].slice(0, 500),
  };
}
async function repositoryAction(
  access: GitHubAccess,
  base: string,
  operation: string,
  ref: string,
  page: number,
): Promise<Json> {
  if (operation === "getRepository") {
    const repo = record((await requestGitHub(access, base)).data);
    if (
      typeof repo.full_name !== "string" ||
      typeof repo.default_branch !== "string" ||
      typeof repo.html_url !== "string"
    )
      throw Error("Invalid repository.");
    return {
      repository: repo.full_name,
      url: repo.html_url,
      defaultBranch: repo.default_branch,
      private: repo.private === true,
      archived: repo.archived === true,
    };
  }
  const branches = operation === "getBranch" || operation === "listBranches";
  const path = base + (branches ? "/branches" : "/commits");
  const project = branches ? branchSummary : commitSummary;
  if ((ref || operation.startsWith("get")) && !validRef(ref))
    throw Error("Invalid ref.");
  if (operation.startsWith("get"))
    return project(
      (await requestGitHub(access, `${path}/${encodeURIComponent(ref)}`)).data,
    );
  if (!Number.isInteger(page) || page < 1 || page > 1000)
    throw Error("Invalid page.");
  const query = new URLSearchParams({ per_page: "30", page: String(page) });
  if (!branches && ref) query.set("sha", ref);
  const { data, headers } = await requestGitHub(access, `${path}?${query}`);
  if (!Array.isArray(data)) throw Error("Invalid list.");
  return {
    items: data.map(project),
    nextPage: nextPage(headers, Number(page)),
  };
}
