import { randomBytes } from "node:crypto";
import { OAuthProviderSchema, oauthCatalog } from "@workflow/contracts";
import { startOAuth } from "../../../../lib/api/oauth";
import { cookie, failed, redirectTo } from "../../flow";
export async function POST(
  req: Request,
  { params }: { params: Promise<{ provider: string }> },
) {
  const origin = process.env.OAUTH_WEB_ORIGIN;
  const result = OAuthProviderSchema.safeParse((await params).provider);
  if (
    !result.success ||
    !origin ||
    req.headers.get("origin") !== origin ||
    req.headers.get("content-type")?.split(";")[0] !==
      "application/x-www-form-urlencoded"
  )
    return redirectTo(failed);
  const provider = result.data;
  const binding = randomBytes(32).toString("base64url");
  const form = await req.formData();
  const reconnect = form.has("credentialId")
    ? {
        credentialId: form.get("credentialId"),
        revision: Number(form.get("revision")),
      }
    : undefined;
  const services = form.getAll("service");
  const response = await startOAuth({
    origin,
    binding,
    provider,
    reconnect,
    incremental: provider === "google" && reconnect ? true : undefined,
    services: services.length ? services : undefined,
  });
  if ("error" in response) return redirectTo(failed);
  const url = URL.parse(response.url);
  const allowed = new URL(oauthCatalog[provider].authorize);
  if (
    !url ||
    url.origin !== allowed.origin ||
    url.pathname !== allowed.pathname ||
    url.username ||
    url.password ||
    url.hash
  )
    return redirectTo(failed);
  const redirect = redirectTo(url.href);
  redirect.cookies.set({
    ...cookie(provider),
    value: [binding, ...(response.services ?? services)].join("."),
    maxAge: 600,
  });
  return redirect;
}
