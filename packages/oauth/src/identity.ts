import { providerRequest, type Transport } from "./exchange";
import { notionSubject, notionVersion } from "./notion";
import { OAuthError, object, type ProviderId, type Tokens } from "./tokens";

export async function identifyAccount(
  id: ProviderId,
  tokens: Pick<Tokens, "access" | "notionSubject">,
  transport?: Transport,
) {
  if (id === "microsoft") {
    const user = await providerRequest(
      "https://graph.microsoft.com/v1.0/me?$select=id,userPrincipalName",
      { method: "GET", headers: { Authorization: `Bearer ${tokens.access}` } },
      transport,
    );
    if (
      typeof user.id !== "string" ||
      !/^[a-zA-Z0-9-]{8,100}$/.test(user.id) ||
      typeof user.userPrincipalName !== "string" ||
      !/^[^\s@]+@[^\s@]+$/.test(user.userPrincipalName)
    )
      throw new OAuthError();
    return { subject: user.id, account: user.userPrincipalName };
  }
  if (id === "notion") {
    const user = await providerRequest(
      "https://api.notion.com/v1/users/me",
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${tokens.access}`,
          "Notion-Version": notionVersion,
        },
      },
      transport,
    );
    const bot = object(user.bot);
    const subject = notionSubject(bot.workspace_id, user.id);
    if (
      user.object !== "user" ||
      user.type !== "bot" ||
      (tokens.notionSubject && tokens.notionSubject !== subject)
    )
      throw new OAuthError();
    const account =
      (typeof bot.workspace_name === "string" && bot.workspace_name.trim()) ||
      "Workspace " + subject.slice(0, 8);
    return { subject, account };
  }
  if (id === "google") {
    const user = await providerRequest(
      "https://openidconnect.googleapis.com/v1/userinfo",
      { method: "GET", headers: { Authorization: `Bearer ${tokens.access}` } },
      transport,
    );
    if (
      typeof user.sub !== "string" ||
      !/^[0-9A-Za-z_-]{1,255}$/.test(user.sub) ||
      user.email_verified !== true ||
      typeof user.email !== "string" ||
      !/^\S+@\S+$/.test(user.email)
    )
      throw new OAuthError();
    return { subject: user.sub, account: user.email };
  }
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
