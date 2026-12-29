import {
  conversionEvents,
  logConversions,
  pages,
} from "../../../lib/public-site";

// The public collector accepts no body. Cap log volume per web process.
let minute = 0;
let writes = 0;
export async function POST(request: Request) {
  if (!logConversions) return new Response(null, { status: 404 });
  const headers = request.headers;
  if (
    headers.get("sec-fetch-site") !== "same-origin" ||
    headers.has("next-action") ||
    headers.has("authorization") ||
    headers.has("cookie") ||
    headers.get("sec-gpc") === "1" ||
    headers.get("dnt") === "1" ||
    headers.has("transfer-encoding") ||
    (headers.get("content-length") ?? "0") !== "0" ||
    new URL(request.url).search
  )
    return new Response(null, { status: 400 });
  const page = pages.find((p) => p.key === headers.get("x-orcause-page"))?.key;
  const event = conversionEvents.find(
    (e) => e === headers.get("x-orcause-event"),
  );
  if (!page || !event) return new Response(null, { status: 400 });
  // Next may wrap even an empty POST in a stream. Never buffer a payload.
  if (request.body) {
    const reader = request.body.getReader();
    try {
      if (!(await reader.read()).done) {
        await reader.cancel();
        return new Response(null, { status: 400 });
      }
    } finally {
      reader.releaseLock();
    }
  }
  const now = Math.floor(Date.now() / 60000);
  if (now !== minute) {
    minute = now;
    writes = 0;
  }
  if (++writes > 600) return new Response(null, { status: 429 });
  console.info(JSON.stringify({ source: "orcause.marketing", page, event }));
  return new Response(null, { status: 204 });
}
