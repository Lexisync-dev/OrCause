import { OAuthError } from "./tokens";
export const notionVersion = "2025-09-03";
function id(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^(?:[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.test(
      value,
    )
  )
    throw new OAuthError();
  return value.replaceAll("-", "").toLowerCase();
}
export function notionSubject(workspace: unknown, bot: unknown) {
  return id(workspace) + ":" + id(bot);
}
