import { slackClient, type Transport } from "./client";
export async function testSlackBot(token: string, transport?: Transport) {
  const result = await slackClient(token, transport)("auth.test");
  if (
    typeof result.bot_id !== "string" ||
    !result.bot_id ||
    typeof result.team_id !== "string" ||
    !result.team_id
  )
    throw new Error("Invalid bot identity.");
  return { connected: true, workspaceId: result.team_id };
}
