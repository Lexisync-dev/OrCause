import {
  providerJson,
  providerSignal,
  record,
  type Transport,
} from "../core/json";
import { limits } from "./limits";
export interface GitHubAccess {
  token: string;
  credentialId: string;
  transport?: Transport;
  signal?: AbortSignal;
}
export async function requestGitHub(
  access: GitHubAccess,
  path: string,
  body?: Record<string, unknown>,
  method = body ? "POST" : "GET",
) {
  const signal = providerSignal(access.signal);
  signal.throwIfAborted();
  if (!access.transport) limits.check(access.credentialId);
  const response = await (access.transport ?? fetch)(
    `https://api.github.com${path}`,
    {
      method,
      signal,
      redirect: "error",
      credentials: "omit",
      headers: {
        Authorization: `Bearer ${access.token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "orCause-Workflows",
        "Content-Type": "application/json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: body ? JSON.stringify(body) : undefined,
    },
  );
  if (!response.ok) await response.body?.cancel();
  limits.observe(access.credentialId, response, !access.transport);
  return {
    data:
      response.status === 204
        ? null
        : await providerJson(response, access.token),
    headers: response.headers,
  };
}
export async function checkGitHub(access: GitHubAccess) {
  const { login } = record((await requestGitHub(access, "/user")).data);
  if (typeof login !== "string" || !login)
    throw Error("Missing GitHub identity.");
  return { login };
}
