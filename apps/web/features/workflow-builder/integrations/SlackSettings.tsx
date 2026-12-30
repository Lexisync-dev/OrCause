import { Button, Choice, ChoiceOption, Input, Label } from "@workflow/ui";
import Link from "next/link";
import { useState } from "react";
import { slackChannels } from "../../../lib/api/credentials";
import { useCredentials } from "../../../lib/query/resources";
import { useApiMutation } from "../../../lib/query/useApi";

type Settings = Record<string, string>;
export function SlackSettings({
  config,
  change,
}: {
  config: Settings;
  change: (next: Settings) => void;
}) {
  const vault = useCredentials();
  const bots = vault.data?.enabled
    ? vault.data.credentials.filter(
        (c) => !c.revokedAt && c.kind === "slackBot",
      )
    : [];
  const selected = bots.find((c) => c.id === config.credentialId);
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex items-center justify-between">
        <Label htmlFor="setting-credentialId">Slack bot</Label>
        <Link
          href="/credentials"
          target="_blank"
          className="text-xs text-muted-foreground underline underline-offset-4"
        >
          Manage bots ↗
        </Link>
      </div>
      {vault.isError ? (
        <p role="alert">Could not load credentials.</p>
      ) : (
        vault.data &&
        !bots.length && (
          <p className="text-xs text-muted-foreground">
            {vault.data.enabled
              ? "Add a Slack bot with chat:write to send messages."
              : "Enable credential encryption to connect Slack."}
          </p>
        )
      )}
      <Choice
        className="w-full"
        id="setting-credentialId"
        value={config.credentialId}
        onValueChange={(credentialId) =>
          change({ ...config, credentialId, channel: "" })
        }
      >
        <ChoiceOption value="">Choose a bot</ChoiceOption>
        {!selected && config.credentialId && (
          <ChoiceOption value={config.credentialId} disabled>
            Unavailable bot
          </ChoiceOption>
        )}
        {bots.map((c) => (
          <ChoiceOption key={c.id} value={c.id}>
            {c.name}
          </ChoiceOption>
        ))}
      </Choice>
      <ChannelPicker
        key={`${selected?.id}-$selected?.revision`}
        bot={selected?.id}
        value={config.channel}
        select={(channel) => change({ ...config, channel })}
      />
      <p className="text-xs text-muted-foreground">
        {config.valueMode === "expression"
          ? "Message limit after evaluation"
          : `Message length · ${config.value.length} /`}{" "}
        4,000 characters
      </p>
    </div>
  );
}
function ChannelPicker({
  bot,
  value,
  select,
}: {
  bot?: string;
  value: string;
  select: (id: string) => void;
}) {
  const list = useApiMutation(slackChannels);
  const [privateOnly, setPrivate] = useState(false);
  const [items, setItems] = useState<{ id: string; name: string }[]>([]);
  const load = (cursor = "") => {
    if (bot)
      list.mutate([bot, privateOnly, cursor], {
        onSuccess: (page) =>
          setItems((previous) =>
            Array.from(
              new Map(
                [...(cursor ? previous : []), ...page.channels].map((c) => [
                  c.id,
                  c,
                ]),
              ).values(),
            ),
          ),
      });
  };
  return (
    <>
      <Label htmlFor="setting-channel">Channel ID</Label>
      <Input
        id="setting-channel"
        value={value}
        placeholder="C0123456789"
        onChange={(e) => select(e.target.value.trim())}
      />
      <div className="flex flex-wrap gap-2">
        <Choice
          aria-label="Channel visibility"
          value={privateOnly ? "private" : "public"}
          disabled={list.isPending}
          onValueChange={(v) => {
            setPrivate(v === "private");
            setItems([]);
            list.reset();
          }}
        >
          <ChoiceOption value="public">Public</ChoiceOption>
          <ChoiceOption value="private">Private</ChoiceOption>
        </Choice>
        <Button
          type="button"
          variant="outline"
          disabled={!bot || list.isPending}
          onClick={() => load(list.data?.next)}
        >
          {list.isPending
            ? "Loading…"
            : list.data?.next
              ? "Load more"
              : "List channels"}
        </Button>
      </div>
      {items.length > 0 && (
        <Choice
          aria-label="Joined channels"
          value={items.some((c) => c.id === value) ? value : ""}
          onValueChange={select}
        >
          <ChoiceOption value="" disabled>
            Choose a channel
          </ChoiceOption>
          {items.map((c) => (
            <ChoiceOption key={c.id} value={c.id}>
              #{c.name}
            </ChoiceOption>
          ))}
        </Choice>
      )}
      <span className="text-xs text-muted-foreground" role="status">
        {list.error?.message ??
          (list.data && !items.length
            ? "No joined channels on this page."
            : `Joined channels only. Listing requires $privateOnly?"groups:read":"channels:read". You can also enter an ID directly.`)}
      </span>
    </>
  );
}
