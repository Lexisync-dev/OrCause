import type { NodeContext } from "@workflow/engine";
import { checkJson, hasRequestBody } from "@workflow/node-definitions";
import type { HttpClient } from "@workflow/sdk";
import type { HttpTarget, Json } from "@workflow/types";
import { type HttpKind, integrationTarget } from "./permissions";
import { createRateLimiter } from "./rate-limit";

const take = createRateLimiter();
export interface HttpAccess {
  targets: HttpTarget[];
  transport?: (
    target: HttpTarget,
    url: string,
    init: RequestInit,
  ) => Promise<Response>;
  authorize: (
    target: HttpTarget,
    send: (secret?: string) => Promise<void>,
  ) => Promise<void>;
}

const maxBytes = 65536;
function rejectRequest(): never {
  throw new Error("HTTP request failed.");
}

async function readJson(response: Response, secret?: string): Promise<Json> {
  if (response.status === 204) return null;
  if (
    !response.body ||
    !/^application\/(?:[\w.+-]+\+)?json(?:\s*;|$)/i.test(
      response.headers.get("content-type") ?? "",
    )
  )
    rejectRequest();
  const reader = response.body.getReader();
  const bytes = new Uint8Array(maxBytes);
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (size + value.length > maxBytes) rejectRequest();
      bytes.set(value, size);
      size += value.length;
    }
  } finally {
    await reader.cancel();
  }
  const text = new TextDecoder("utf-8", { fatal: true }).decode(
    bytes.subarray(0, size),
  );
  const result: Json = JSON.parse(text);
  checkJson(result);
  // Reject the whole response if a provider reflects authentication, even escaped in JSON.
  function inspect(value: Json) {
    if (typeof value === "string" && secret && value.includes(secret))
      rejectRequest();
    if (value && typeof value === "object")
      for (const [key, item] of Object.entries(value)) {
        if (
          /^(?:authorization|proxy-authorization|x-api-key|cookie|set-cookie|password|secret|(?:access|refresh|id)[_-]?token|token|api[_-]?key)$/i.test(
            key,
          )
        )
          rejectRequest();
        inspect(key);
        inspect(item);
      }
  }
  inspect(result);
  if (secret && text.includes(secret)) rejectRequest();
  return result;
}

export function createHttpClient(
  nodeKind: HttpKind,
  ctx: NodeContext,
  access?: HttpAccess,
): HttpClient {
  if (!access || ctx.attempt !== 1) rejectRequest();
  const target = integrationTarget(nodeKind, access.targets, ctx.config);
  if (!target) rejectRequest();
  let sent = false;
  return Object.freeze({
    async request(value?: Json) {
      if (sent || hasRequestBody(target.method) !== (value !== undefined))
        rejectRequest();
      sent = true;
      return send(ctx, access, target, value);
    },
  });
}

async function send(
  ctx: NodeContext,
  access: HttpAccess,
  target: HttpTarget,
  value?: Json,
) {
  const deadline = AbortSignal.timeout(10000);
  const signal = ctx.signal
    ? AbortSignal.any([deadline, ctx.signal])
    : deadline;
  const { method, url, kind } = target;
  let body: string | undefined;
  if (value !== undefined) {
    checkJson(value);
    body = JSON.stringify(value);
    if (new TextEncoder().encode(body).length > maxBytes) rejectRequest();
  }
  let status = 0;
  const out: Record<string, Json> = {};
  try {
    await access.authorize(target, async (secret) => {
      signal.throwIfAborted();
      const headers = new Headers({ Accept: "application/json" });
      if (body !== undefined) headers.set("Content-Type", "application/json");
      if (kind && !secret) rejectRequest();
      if (secret && kind === "bearer")
        headers.set("Authorization", `Bearer ${secret}`);
      if (secret && kind === "apiKey") headers.set("X-API-Key", secret);
      if (!access.transport && !take(target)) rejectRequest();
      const transport = access.transport?.bind(null, target) ?? fetch;
      const response = await transport(url, {
        method,
        headers,
        body,
        signal,
        redirect: "manual",
        credentials: "omit",
        keepalive: false,
      });
      try {
        if (!response.ok) rejectRequest();
        status = response.status;
        if (target.response === "json")
          out.body = await readJson(response, secret);
      } finally {
        if (!response.body?.locked) await response.body?.cancel();
      }
    });
    if (!status) rejectRequest();
    return { status, ...out };
  } catch {
    return rejectRequest();
  }
}
