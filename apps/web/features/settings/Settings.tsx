"use client";
import { Button, Choice, ChoiceOption, PageHeader, toast } from "@workflow/ui";
import { Check } from "lucide-react";
import { useAnimate, useReducedMotion } from "motion/react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import {
  defaults,
  type Preferences,
  usePreferences,
} from "../../lib/stores/preferences";

function Preference({
  title,
  hint,
  value,
  options,
  change,
}: {
  title: string;
  hint: string;
  value: string;
  options: string[][];
  change: (v: string) => void;
}) {
  const [confirmation, animate] = useAnimate<HTMLSpanElement>();
  const reduced = useReducedMotion();
  function select(next: string) {
    change(next);
    if (!confirmation.current || reduced) return;
    animate(
      confirmation.current,
      { opacity: [0, 1, 1, 0] },
      { duration: 1.1, times: [0, 0.12, 0.8, 1], ease: "easeOut" },
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 py-5">
      <div className="max-w-md">
        <h2 className="font-medium">
          {title}
          <span
            aria-hidden
            ref={confirmation}
            className="relative inline-block align-middle opacity-0"
          >
            <Check className="absolute top-1/2 left-2 size-4 -translate-y-1/2 text-success" />
          </span>
        </h2>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <Choice
        aria-label={title}
        className="w-full sm:w-60"
        value={value}
        onValueChange={select}
      >
        {options.map(([id, name]) => (
          <ChoiceOption key={id} value={id}>
            {name}
          </ChoiceOption>
        ))}
      </Choice>
    </div>
  );
}
export default function Settings() {
  const prefs = usePreferences();
  const { theme, setTheme } = useTheme();
  const [mounted, ready] = useState(false);
  useEffect(() => ready(true), []);
  function change(patch: Partial<Preferences>) {
    if (!prefs.update(patch))
      toast.warning(
        "Browser storage unavailable. Preferences will reset on reload.",
      );
  }
  return (
    <section className="max-w-4xl">
      <PageHeader
        title="Workspace settings"
        description="Changes apply immediately in this browser."
      />
      <fieldset
        disabled={!mounted}
        aria-label="Workspace preferences"
        className="min-w-0 divide-y rounded-lg border bg-card px-5"
      >
        <Preference
          title="Appearance"
          hint="Use the device theme or choose a fixed palette."
          value={mounted ? (theme ?? "system") : "system"}
          options={[
            ["system", "System"],
            ["light", "Lexisync Light"],
            ["dark", "Lexisync Dark"],
          ]}
          change={setTheme}
        />
        <Preference
          title="Execution time zone"
          hint="For execution timestamps. Calendar schedules use the trigger’s own time zone."
          value={prefs.zone}
          options={[
            ["", "Device"],
            ["UTC", "UTC"],
            ...Intl.supportedValuesOf("timeZone")
              .filter((z) => z !== "UTC")
              .map((z) => [z, z]),
          ]}
          change={(zone) => change({ zone })}
        />
        <Preference
          title="Server autosave"
          hint="Default for newly opened saved workflows. Published graphs stay immutable. Edits create drafts."
          value={String(prefs.automatic)}
          options={[
            ["false", "Manual save"],
            ["true", "Autosave"],
          ]}
          change={(v) => change({ automatic: v === "true" })}
        />
        <Preference
          title="Autosave delay"
          hint="Wait for a pause in editing before saving."
          value={String(prefs.delay)}
          options={[
            ["1600", "1.6 seconds"],
            ["3000", "3 seconds"],
            ["5000", "5 seconds"],
          ]}
          change={(v) => change({ delay: Number(v) })}
        />
        <Preference
          title="Command shortcut"
          hint="Open workflow search and builder actions."
          value={prefs.shortcut}
          options={["k", "j", "/"].map((k) => [
            k,
            `Ctrl / ⌘ ${k.toUpperCase()}`,
          ])}
          change={(shortcut) => change({ shortcut })}
        />
        <Preference
          title="Execution history window"
          hint="Default view in Executions. Older runs remain available. No stored runs are deleted."
          value={String(prefs.days)}
          options={[
            ["0", "All history"],
            ...["7", "30", "90"].map((d) => [d, `Last ${d} days`]),
          ]}
          change={(v) => change({ days: Number(v) })}
        />
        <div id="notifications">
          <Preference
            title="Notification bell"
            hint="Choose which unread items count toward the workspace badge in this browser."
            value={prefs.inbox}
            options={[
              ["all", "All activity"],
              ["important", "Needs attention"],
              ["off", "Hide badge"],
            ]}
            change={(inbox) => change({ inbox })}
          />
        </div>
        <Preference
          title="Run notifications"
          hint="In-app messages for worker runs tracked in this builder tab."
          value={prefs.notices}
          options={[
            ["off", "Off"],
            ["failures", "Failures only"],
            ["all", "All completions"],
          ]}
          change={(notices) => change({ notices })}
        />
      </fieldset>
      <Button
        disabled={!mounted}
        className="mt-5"
        variant="outline"
        onClick={() => {
          change(defaults);
          setTheme("system");
        }}
      >
        Reset preferences
      </Button>
    </section>
  );
}
