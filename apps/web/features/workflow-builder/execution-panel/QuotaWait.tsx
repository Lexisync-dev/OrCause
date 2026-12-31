import type { RateLimitWait } from "@workflow/contracts";
import { Timer } from "lucide-react";
import { useEffect, useState } from "react";

const providers = {
  google: "Google",
  github: "GitHub",
  slack: "Slack",
  http: "HTTP",
};
export function QuotaWait({
  quota,
  node,
  resumeAt,
}: {
  quota: RateLimitWait;
  node: string;
  resumeAt: string;
}) {
  const [now, setNow] = useState(Date.now);
  const deadline = Date.parse(resumeAt);
  useEffect(() => {
    const tick = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= deadline) clearInterval(tick);
    }, 1000);
    return () => clearInterval(tick);
  }, [deadline]);
  const seconds = Math.ceil((deadline - now) / 1000);
  const unavailable = quota.scope === "unavailable";
  const scope =
    quota.provider === "slack" && quota.scope === "resource"
      ? "channel"
      : quota.scope;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
      <Timer
        aria-hidden
        className="size-4 shrink-0 text-amber-600 dark:text-amber-400"
      />
      <div className="min-w-0 flex-1 basis-40">
        <p className="font-medium">
          {providers[quota.provider]} ·{" "}
          {unavailable ? "Quota check unavailable" : `${scope} rate limit`}
        </p>
        <p className="mt-1 break-words text-muted-foreground">
          {node} · Request pending
        </p>
      </div>
      <time
        dateTime={resumeAt}
        title={new Date(deadline).toLocaleString()}
        className="tabular-nums text-muted-foreground"
      >
        {seconds <= 0
          ? "Awaiting scheduler"
          : seconds <= 60
            ? `Recheck in ${seconds}s`
            : `Recheck ${new Date(deadline).toLocaleString()}`}
      </time>
    </div>
  );
}
