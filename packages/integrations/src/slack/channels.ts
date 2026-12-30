import { slackClient, type Transport } from "./client";
export async function listSlackChannels(
  token: string,
  privateOnly: boolean,
  cursor: string,
  transport?: Transport,
) {
  const result = await slackClient(token, transport)("conversations.list", {
    types: privateOnly ? "private_channel" : "public_channel",
    limit: 100,
    exclude_archived: true,
    ...(cursor && { cursor }),
  });
  if (!Array.isArray(result.channels))
    throw new Error("Invalid Slack channel page.");
  const channels: { id: string; name: string }[] = [];
  for (const channel of result.channels) {
    if (
      channel?.is_member === true &&
      !channel.is_archived &&
      typeof channel.name === "string" &&
      typeof channel.id === "string" &&
      /^[CG][A-Z0-9]{7,24}$/.test(channel.id)
    )
      channels.push({ id: channel.id, name: channel.name });
  }
  const meta = result.response_metadata;
  const next =
    meta && typeof meta === "object" && "next_cursor" in meta
      ? meta.next_cursor
      : "";
  return {
    channels,
    next: typeof next === "string" && next !== cursor ? next : "",
  };
}
