import { NextResponse } from "next/server";
export function cookie(provider: string) {
  const secure = process.env.OAUTH_WEB_ORIGIN?.startsWith("https://") ?? false;
  return {
    name: `${secure ? "__Host-" : ""}orcause-oauth-${provider}`,
    secure,
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
  };
}
export function redirectTo(location: string) {
  return new NextResponse(null, {
    status: 303,
    headers: {
      Location: location,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
export const failed = "/credentials?oauth=failed";
