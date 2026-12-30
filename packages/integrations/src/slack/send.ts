import { isSlackFailure, slackFailure } from "@workflow/errors";
import type { HttpClient } from "@workflow/sdk";
import { slackClient, type Transport } from "./client";
export function slackDelivery(
  authorize: (send: (token: string) => Promise<void>) => Promise<void>,
  signal?: AbortSignal,
  transport?: Transport,
): HttpClient {
  let used = false;
  return {
    async request(body) {
      if (
        used ||
        !body ||
        typeof body !== "object" ||
        Array.isArray(body) ||
        typeof body.channel !== "string" ||
        typeof body.text !== "string"
      )
        throw new Error("Invalid Slack request.");
      used = true;
      const { channel, text } = body;
      let timestamp = "";
      let failure = slackFailure("SLACK_AUTH");
      try {
        await authorize(async (token) => {
          try {
            const result = await slackClient(token, transport)(
              "chat.postMessage",
              {
                channel,
                text,
                mrkdwn: false,
                parse: "none",
                unfurl_links: false,
                unfurl_media: false,
              },
              signal,
            );
            if (
              result.channel !== channel ||
              typeof result.ts !== "string" ||
              !/^\d+\.\d+$/.test(result.ts)
            )
              throw new Error("Invalid Slack response.");
            timestamp = result.ts;
          } catch (error) {
            failure = isSlackFailure(error)
              ? error
              : slackFailure("SLACK_FAILED");
            throw failure;
          }
        });
      } catch {
        throw failure;
      }
      if (!timestamp) throw new Error("Missing Slack receipt.");
      return { status: 200, body: { channel, ts: timestamp } };
    },
  };
}
