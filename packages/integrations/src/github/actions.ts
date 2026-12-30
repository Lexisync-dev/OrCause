import type { HttpClient, Json } from "@workflow/sdk";
import { record } from "../core/json";
import { type GitHubAccess, requestGitHub } from "./client";
import { repoPath } from "./discovery";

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
        nextPage: headers.get("link")?.includes('rel="next"')
          ? Number(page) + 1
          : null,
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
      await authorize(async (token) => {
        result = await githubAction({ token, credentialId, signal }, params);
      });
      if (result === undefined) throw Error("Missing GitHub receipt.");
      return { status: 200, body: result };
    },
  };
}
