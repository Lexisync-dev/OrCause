import { providerRequest, type Transport } from "./exchange";
import { OAuthError, type ProviderId, type Tokens } from "./tokens";

export async function identifyAccount(
  id: ProviderId,
  tokens: Tokens,
  transport?: Transport,
) {
  if (id !== "github") throw new OAuthError();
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
