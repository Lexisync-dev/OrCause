import type { ExecutionWait } from "@workflow/contracts";
import { Webhook } from "lucide-react";
import { Endpoint } from "../integrations/WebhookPanel";

export function CallbackWait({
  callback,
}: {
  callback: NonNullable<ExecutionWait["callback"]>;
}) {
  const expires = new Date(callback.expiresAt);
  if (callback.receivedAt)
    return (
      <p role="status" className="text-sm">
        Callback received. Waiting for a worker…
      </p>
    );
  if (expires.getTime() <= Date.now())
    return (
      <p role="status" className="text-sm">
        Callback expired. Waiting for a worker…
      </p>
    );
  return (
    <section
      aria-label="Waiting for webhook"
      className="grid min-w-0 gap-3 rounded-lg border border-border-subtle bg-muted/30 p-3 text-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Webhook size={16} aria-hidden />
        <strong>Waiting for webhook</strong>
        <time
          className="text-xs text-muted-foreground"
          dateTime={callback.expiresAt}
        >
          Expires {expires.toLocaleString()}
        </time>
      </div>
      <Endpoint label="Callback" url={callback.url} />
      <p className="text-xs text-muted-foreground">
        POST a JSON object with <code>X-Webhook-Secret</code>. This URL accepts
        one response.
      </p>
    </section>
  );
}
