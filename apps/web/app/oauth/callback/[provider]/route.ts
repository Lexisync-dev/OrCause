import { OAuthProviderSchema } from "@workflow/contracts";
import type { NextRequest } from "next/server";
import { completeOAuth } from "../../../../lib/api/oauth";
import { cookie, failed, redirectTo } from "../../flow";
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ provider: string }> },
) {
  const result = OAuthProviderSchema.safeParse((await params).provider);
  if (!result.success) return redirectTo(failed);
  const provider = result.data;
  const [binding, ...services] =
    req.cookies.get(cookie(provider).name)?.value.split(".") ?? [];
  const query = req.nextUrl.searchParams;
  if (!binding || query.getAll("state").length !== 1) return redirectTo(failed);
  const code =
    !query.has("error") && query.getAll("code").length === 1
      ? query.get("code")
      : "";
  const response = await completeOAuth({
    binding,
    services: services.length ? services : undefined,
    provider,
    state: query.get("state"),
    code,
  });
  const redirect = redirectTo(
    "error" in response ? failed : "/credentials?oauth=connected",
  );
  redirect.cookies.set({ ...cookie(provider), value: "", maxAge: 0 });
  return redirect;
}
