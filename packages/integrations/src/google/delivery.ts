import { readFileResponse } from "@workflow/binary";
import { WorkflowStop } from "@workflow/errors";
import type { HttpClient, Json } from "@workflow/sdk";
import {
  providerJson,
  providerSignal,
  record,
  type Transport,
} from "../core/json";
export type GoogleRequest = (
  input: Record<string, unknown>,
  account: string,
) => {
  url: string;
  multipart?: { type: string; body: Blob };
  download?: string;
  method?: "PATCH" | "GET" | "PUT" | "POST";
  body?: unknown;
  receipt: (result: Record<string, unknown>) => Json;
};
export function googleDelivery(
  prepare: GoogleRequest,
  authorize: (
    send: (token: string, account: string) => Promise<void>,
  ) => Promise<void>,
  signal?: AbortSignal,
  transport: Transport = fetch,
): HttpClient {
  let used = false;
  return {
    async request(input) {
      if (used) throw Error("Google request already attempted.");
      used = true;
      let receipt: Json | undefined;
      let failure = new WorkflowStop(
        "GOOGLE_AUTH",
        "Check the connected account and requested Google permissions.",
      );
      try {
        await authorize(async (token, account) => {
          const request = prepare(record(input), account);
          const timeout = providerSignal(signal);
          timeout.throwIfAborted();
          failure = new WorkflowStop(
            "GOOGLE_DELIVERY",
            request.method === "GET"
              ? "Google could not return the requested data. Check access and size."
              : "Google did not confirm the operation. Check for a completed write before retrying.",
          );
          const response = await transport(request.url, {
            method: request.method ?? "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": request.multipart?.type ?? "application/json",
            },
            credentials: "omit",
            redirect: "error",
            signal: timeout,
            body: request.multipart?.body ?? JSON.stringify(request.body),
          });
          if (!response.ok) {
            await response.body?.cancel();
            if (response.status === 429)
              failure = new WorkflowStop(
                "GOOGLE_LIMIT",
                "Google rate limit reached. Wait before running again.",
              );
            if (response.status === 401 || response.status === 403)
              failure = new WorkflowStop(
                "GOOGLE_ACCESS",
                "Check Google API enablement, account permissions and quota.",
              );
            throw failure;
          }
          receipt = request.download
            ? await readFileResponse(response, request.download, token)
            : request.receipt(record(await providerJson(response, token)));
        });
      } catch {
        throw failure;
      }
      if (!receipt) throw failure;
      return { status: 200, body: receipt };
    },
  };
}
