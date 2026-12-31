import { Button } from "@workflow/ui";
export function SlackTriggerPreview({
  config,
  useSample: setSample,
}: {
  config: Record<string, string>;
  useSample?: (value: string) => void;
}) {
  const { event, channel } = config;
  const data = {
    channel: channel || "C012345678",
    user: "U12345678",
    team: "T12345678",
    ...(event === "channel_created"
      ? { name: "announcements" }
      : {
          ts: "1700000000.123456",
          ...(event.startsWith("reaction_")
            ? { reaction: "eyes" }
            : { text: "Please review this update" }),
        }),
  };
  const sample = {
    method: "POST",
    headers: { "content-type": "application/json" },
    eventId: "EvExample",
    query: {},
    body: { provider: "slack", type: event, data },
  };
  return (
    <div className="grid gap-2 text-xs text-muted-foreground">
      <p>
        Subscribe to{" "}
        <code>
          {event === "message" ? "message.channels or message.groups" : event}
        </code>{" "}
        in your Slack app. Share the request URL across workflows.
      </p>
      {setSample && (
        <Button
          variant="outline"
          onClick={() => setSample(JSON.stringify(sample, null, 2))}
        >
          Use example event for previews
        </Button>
      )}
    </div>
  );
}
