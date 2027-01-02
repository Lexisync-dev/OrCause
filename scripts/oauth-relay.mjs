// Local development only. Run without workspace environment or provider secrets.
export const callbackHost = "oauth.lexisync.work";
export const callbackPort = 18742;
const paths = new Set([
  "/oauth/callback/microsoft",
  "/oauth/callback/notion",
  "/oauth/callback/slack",
]);
const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
};

export function relay(req) {
  const url = new URL(req.url);
  if (
    req.method !== "GET" ||
    req.headers.get("host") !== callbackHost ||
    !paths.has(url.pathname)
  )
    return new Response(null, { status: 404, headers });
  const params = url.searchParams;
  const state = params.get("state");
  const denied = params.has("error");
  const code = params.get("code");
  if (
    url.search.length > 4096 ||
    params.getAll("state").length !== 1 ||
    !state ||
    !/^[a-zA-Z0-9_-]{43}$/.test(state) ||
    (denied
      ? params.has("code") || params.getAll("error").length !== 1
      : params.getAll("code").length !== 1 ||
        !code ||
        !/^[-A-Za-z0-9._~]{1,1024}$/.test(code))
  )
    return new Response(null, { status: 400, headers });
  const target = new URL("http://127.0.0.1:3000");
  target.pathname = url.pathname;
  target.searchParams.set("state", state);
  if (denied) target.searchParams.set("error", "access_denied");
  else target.searchParams.set("code", code);
  return new Response(null, {
    status: 303,
    headers: { ...headers, Location: target.href },
  });
}

if (import.meta.main)
  Bun.serve({
    hostname: "127.0.0.1",
    port: callbackPort,
    development: false,
    maxRequestBodySize: 1024,
    fetch: relay,
    error: () => new Response(null, { status: 400, headers }),
  });
