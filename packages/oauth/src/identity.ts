import { providerRequest, type Transport } from "./exchange";
import { OAuthError, type ProviderId, type Tokens } from "./tokens";

export async function identifyAccount(
  id: ProviderId,
  tokens: Tokens,
  transport?: Transport,
) {
  if (id === "slack") {
    const bot = await providerRequest(
      "https://slack.com/api/auth.test",
      { method: "POST", headers: { Authorization: `Bearer ${tokens.access}` } },
      transport,
    );
    if (
      bot.ok !== true ||
      typeof bot.team_id !== "string" ||
      !/^T[A-Z0-9]+$/.test(bot.team_id) ||
      typeof bot.bot_id !== "string" ||
      !/^B[A-Z0-9]+$/.test(bot.bot_id) ||
      typeof bot.team !== "string" ||
      !bot.team.trim()
    )
      throw new OAuthError();
    return { subject: `${bot.team_id}:${bot.bot_id}`, account: bot.team };
  }
  const user = await providerRequest(
    "https://api.github.com/user",
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${tokens.access}`,
        "User-Agent": "orCause-Workflows",
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
    },
    transport,
  );
  if (
    !Number.isSafeInteger(user.id) ||
    Number(user.id) < 1 ||
    typeof user.login !== "string" ||
    !user.login
  )
    throw new OAuthError();
  return { subject: String(user.id), account: user.login };
}
