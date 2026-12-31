import { record } from "../core/json";
import { type GitHubAccess, requestGitHub } from "./client";
import { repoPath } from "./discovery";

function positive(value: unknown) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1)
    throw Error("Invalid GitHub issue identity.");
  return value;
}

// Fixed-size ascending pages. Overlap the boundary second because multiple
// issues can have the same updated_at. Never follow provider-supplied URLs.
export async function pollGithubIssues(
  access: GitHubAccess,
  repository: string,
  cursor: string | null,
) {
  if (!cursor || !/^\d{10},[1-9]\d{0,8}$/.test(cursor))
    throw Error("Invalid GitHub poll cursor.");
  const [since, page] = cursor.split(",").map(Number);
  const start = Math.floor(Date.now() / 1000);
  const params = new URLSearchParams({
    state: "all",
    sort: "updated",
    direction: "asc",
    since: new Date(since * 1000).toISOString().replace(".000Z", "Z"),
    per_page: "20",
    page: String(page),
  });
  const { data, headers } = await requestGitHub(
    access,
    `${repoPath(repository)}/issues?${params}`,
  );
  if (!Array.isArray(data) || data.length > 20)
    throw Error("Invalid GitHub issue page.");
  let latest = since;
  const events = [];
  for (const raw of data) {
    const row = record(raw);
    const updated = row.updated_at;
    if (typeof updated !== "string" || !Number.isFinite(Date.parse(updated)))
      throw Error("Invalid GitHub issue time.");
    const second = Math.floor(Date.parse(updated) / 1000);
    if (second < latest) throw Error("Unordered GitHub issue page.");
    latest = second;
    if (row.pull_request) continue;
    if (
      typeof row.title !== "string" ||
      (row.state !== "open" && row.state !== "closed")
    )
      throw Error("Invalid GitHub issue.");
    const issue = {
      id: positive(row.id),
      number: positive(row.number),
      title: row.title,
      state: row.state,
      updated_at: updated,
    };
    const body = { repository: { full_name: repository }, issue };
    const digest = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(JSON.stringify(body)),
        ),
      ),
      (byte) => byte.toString(16).padStart(2, "0"),
    ).join("");
    events.push({ id: `issue:${digest}`, type: "issue_updates", body });
  }
  const more = headers.get("link")?.includes('rel="next"');
  // Move past completed seconds before resorting to offsets for large ties.
  const next = Math.max(
    since,
    more ? Math.min(latest - 1, start - 1) : start - 60,
  );
  return {
    hasMore: Boolean(more),
    events,
    cursor: `${next},${more && next === since ? page + 1 : 1}`,
  };
}
