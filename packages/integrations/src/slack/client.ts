import { isSlackFailure, slackFailure } from "@workflow/errors";

function providerError(code: unknown) {
  switch (code) {
    case "invalid_auth":
    case "account_inactive":
    case "token_revoked":
    case "token_expired":
    case "not_authed":
      return slackFailure("SLACK_AUTH");
    case "missing_scope":
    case "no_permission":
      return slackFailure("SLACK_SCOPE");
    case "not_in_channel":
    case "channel_not_found":
    case "is_archived":
      return slackFailure("SLACK_CHANNEL");
    case "ratelimited":
    case "rate_limited":
      return slackFailure("SLACK_RATE_LIMIT");
    default:
      return slackFailure("SLACK_FAILED");
  }
}
export type SlackMethod =
  "auth.test" | "conversations.list" | "chat.postMessage";
export type Transport = (
  url: string,
  options: RequestInit,
) => Promise<Response>;
export type SlackResponse = Record<string, unknown>;
export function slackClient(token: string, transport: Transport = fetch) {
  return async (
    method: SlackMethod,
    body?: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<SlackResponse> => {
    if (
      !["auth.test", "conversations.list", "chat.postMessage"].includes(method)
    )
      throw new Error("Unsupported Slack operation.");
    const deadline = AbortSignal.timeout(10000);
    const abort = signal ? AbortSignal.any([signal, deadline]) : deadline;
    try {
      abort.throwIfAborted();
      const list = method === "conversations.list";
      const url = new URL(`https://slack.com/api/${method}`);
      if (list)
        for (const [key, value] of Object.entries(body ?? {}))
          url.searchParams.set(key, String(value));
      const response = await transport(url.href, {
        method: list ? "GET" : "POST",
        redirect: "error",
        credentials: "omit",
        signal: abort,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json; charset=utf-8",
        },
        body: list ? undefined : JSON.stringify(body ?? {}),
      });
      if (!response.ok || !response.body) {
        await response.body?.cancel();
        if (response.status === 429) throw slackFailure("SLACK_RATE_LIMIT");
        throw new Error();
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let text = "",
        size = 0;
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > 1048576) throw new Error();
          text += decoder.decode(value, { stream: true });
        }
      } finally {
        await reader.cancel();
      }
      const result = JSON.parse(text + decoder.decode());
      if (result?.ok === false) throw providerError(result.error);
      if (result?.ok !== true || JSON.stringify(result).includes(token))
        throw new Error();
      return result;
    } catch (error) {
      throw isSlackFailure(error) ? error : slackFailure("SLACK_FAILED");
    }
  };
}
