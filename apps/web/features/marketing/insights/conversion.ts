"use client";
import {
  type Conversion,
  eventPath,
  logConversions,
  pages,
} from "../../../lib/public-site";

// Only fixed names can leave the page. Do not send URLs, user data or credentials.
export function conversion(event: Conversion) {
  if (
    navigator.doNotTrack === "1" ||
    ("globalPrivacyControl" in navigator && navigator.globalPrivacyControl)
  )
    return;
  const page = pages.find((p) => p.path === location.pathname)?.key;
  if (!page) return;
  window.dispatchEvent(
    new CustomEvent("orcause:conversion", { detail: { event, page } }),
  );
  if (!logConversions) return;
  void fetch(eventPath, {
    method: "POST",
    mode: "same-origin",
    credentials: "omit",
    keepalive: true,
    referrerPolicy: "no-referrer",
    redirect: "error",
    headers: { "X-Orcause-Page": page, "X-Orcause-Event": event },
  }).catch(() => {
    /* A blocked analytics request must never interrupt navigation. */
  });
}
