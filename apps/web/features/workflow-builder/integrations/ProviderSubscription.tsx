import type { ProviderSelection, WebhookStatus } from "@workflow/contracts";
import { Button, Choice, ChoiceOption, Label } from "@workflow/ui";
import { useId } from "react";
import s from "../builder.module.css";

export function ProviderSubscription({
  status,
  value,
  change,
  disabled,
  onUseSample,
}: {
  status: WebhookStatus;
  value?: ProviderSelection;
  change: (value?: ProviderSelection) => void;
  disabled: boolean;
  onUseSample?: (sample: string) => void;
}) {
  const id = useId();
  const providers = status.integrations ?? [];
  const adapter = providers.find((item) => item.id === value?.provider);
  const sub = status.subscription;
  if (!providers.length && !sub) return null;
  const sample = value && {
    method: "POST",
    headers: { "content-type": "application/json" },
    query: {},
    eventId: "example-1",
    body: {
      provider: value.provider,
      type: value.event,
      data: { orderId: "A-42" },
    },
  };
  return (
    <div className="grid min-w-0 gap-3">
      {status.activeVersionId ? (
        sub && (
          <div className="grid gap-1 rounded-md border p-3 text-xs">
            <strong>
              {adapter?.label ?? sub.provider} · {sub.event}
            </strong>
            <span className="text-muted-foreground">
              {sub.lastReceivedAt
                ? `Last received ${new Date(sub.lastReceivedAt).toLocaleString()}`
                : "Waiting for the first matching event"}
            </span>
            {sub.lastCheckedAt && (
              <span>
                Checked {new Date(sub.lastCheckedAt).toLocaleString()}
              </span>
            )}
            {sub.nextAt && (
              <span>Next poll {new Date(sub.nextAt).toLocaleString()}</span>
            )}
            {sub.failures > 0 && (
              <span role="alert" className="text-destructive">
                {sub.failures} consecutive poll failures
              </span>
            )}
          </div>
        )
      ) : (
        <>
          <div className={s.field}>
            <Label htmlFor={id}>Delivery source</Label>
            <Choice
              id={id}
              disabled={disabled}
              value={value?.provider ?? ""}
              onValueChange={(key) => {
                const item = providers.find((p) => p.id === key);
                change(
                  item
                    ? { provider: item.id, event: item.events[0] }
                    : undefined,
                );
              }}
            >
              <ChoiceOption value="">Standard webhook</ChoiceOption>
              {providers.map((item) => (
                <ChoiceOption key={item.id} value={item.id}>
                  {item.label}
                </ChoiceOption>
              ))}
            </Choice>
          </div>
          {adapter && (
            <div className={s.field}>
              <Label htmlFor={id + "-event"}>Event</Label>
              <Choice
                id={id + "-event"}
                disabled={disabled}
                value={value?.event ?? ""}
                onValueChange={(event) =>
                  change({ provider: adapter.id, event })
                }
              >
                {adapter.events.map((event) => (
                  <ChoiceOption key={event} value={event}>
                    {event}
                  </ChoiceOption>
                ))}
              </Choice>
            </div>
          )}
        </>
      )}
      {value?.provider === "signed-json" && (
        <p className={s.hint}>
          Use POST and sign each JSON delivery with the webhook secret. Only
          matching events start a run.
        </p>
      )}
      {sample && onUseSample && (
        <Button
          variant="outline"
          onClick={() => onUseSample(JSON.stringify(sample, null, 2))}
        >
          Use example event for previews
        </Button>
      )}
    </div>
  );
}
