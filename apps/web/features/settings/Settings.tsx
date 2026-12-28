"use client";
import {
  Choice,
  ChoiceOption,
  motionPresets,
  PageHeader,
  toast,
} from "@workflow/ui";
import {
  Bell,
  Check,
  Database,
  Globe,
  Keyboard,
  Play,
  ShieldCheck,
  Sun,
  Workflow,
} from "lucide-react";
import { motion, useAnimate, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useId, useState } from "react";
import { useContentTransition } from "../../components/shared/useContentTransition";
import { type Preferences, usePreferences } from "../../lib/stores/preferences";
import { clearLocal, DataSettings } from "./DataSettings";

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
        <h3 className="font-medium">
          {title}
          <span
            aria-hidden
            ref={confirmation}
            className="relative inline-block align-middle opacity-0"
          >
            <Check className="absolute top-1/2 left-2 size-4 -translate-y-1/2 text-success" />
          </span>
        </h3>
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
const sections = [
  ["general", "General", Globe],
  ["appearance", "Appearance", Sun],
  ["editor", "Workflow editor", Workflow],
  ["executions", "Execution defaults", Play],
  ["notifications", "Notifications", Bell],
  ["shortcuts", "Keyboard shortcuts", Keyboard],
  ["security", "Security", ShieldCheck],
  ["data", "Data management", Database],
] as const;
const href = (id: string) => `/settings?section=${id}`;
export default function Settings({
  section,
  local,
}: {
  section: string;
  local: boolean;
}) {
  const router = useRouter();
  const [active, title, Icon] =
    sections.find(([key]) => key === section) ?? sections[0];
  const indicator = useId();
  const reduced = useReducedMotion();
  const scope = useContentTransition<HTMLDivElement>(active);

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

  function apply(next: Preferences, palette: string) {
    change(next);
    setTheme(palette);
    if (!next.rememberSearches) clearLocal("searches");
  }
  return (
    <section className="max-w-6xl">
      <PageHeader
        title="Workspace settings"
        description="Preferences apply immediately in this browser."
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[220px_minmax(0,1fr)] items-start">
        <nav
          aria-label="Settings categories"
          className="hidden lg:grid gap-1 border-r"
        >
          {sections.map(([key, name, Mark]) => (
            <Link
              key={key}
              href={href(key)}
              scroll={false}
              aria-current={active === key ? "page" : undefined}
              className="relative px-3 py-2.5 flex items-center gap-3 text-[13px] font-medium text-muted-foreground hover:text-foreground aria-[current=page]:text-foreground"
            >
              {active === key && (
                <motion.span
                  layoutId={reduced ? undefined : indicator}
                  aria-hidden
                  transition={motionPresets.layout}
                  className="absolute -right-px inset-y-0 w-0.5 bg-foreground"
                />
              )}
              <Mark size={15} />
              {name}
            </Link>
          ))}
        </nav>
        <Choice
          aria-label="Settings category"
          className="lg:hidden w-full"
          value={active}
          onValueChange={(key) => router.push(href(key))}
        >
          {sections.map(([key, name]) => (
            <ChoiceOption key={key} value={key}>
              {name}
            </ChoiceOption>
          ))}
        </Choice>
        <div
          ref={scope}
          className="min-w-0 rounded-lg border bg-card px-4 sm:px-6"
        >
          <h2 className="border-b py-4 text-base font-medium flex items-center gap-2">
            <Icon size={18} />
            {title}
          </h2>
          <fieldset
            disabled={!mounted}
            aria-label={title}
            className="min-w-0 divide-y"
          >
            {active === "general" && (
              <>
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
                <div className="py-4 text-sm text-muted-foreground">
                  Current time zone ·{" "}
                  {mounted
                    ? prefs.zone ||
                      Intl.DateTimeFormat().resolvedOptions().timeZone
                    : "Device"}
                </div>
              </>
            )}
            {active === "appearance" && (
              <>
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
                <div className="flex flex-wrap items-center gap-2 py-5 text-xs">
                  {["Ready", "Running", "Failed"].map((name, i) => (
                    <span
                      className="inline-flex items-center gap-2 bg-muted border rounded px-3 py-2"
                      key={name}
                    >
                      <span
                        className={`size-2 rounded-full ${["bg-success", "bg-execution-active", "bg-destructive"][i]}`}
                      />
                      {name}
                    </span>
                  ))}
                </div>
              </>
            )}
            {active === "editor" && (
              <>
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
                  title="Canvas density"
                  hint="Compact mode hides secondary labels and tightens automatic layout."
                  value={prefs.compactCanvas ? "compact" : "normal"}
                  options={[
                    ["normal", "Standard"],
                    ["compact", "Compact"],
                  ]}
                  change={(v) => change({ compactCanvas: v === "compact" })}
                />
              </>
            )}
            {active === "executions" && (
              <>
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
                <Preference
                  title="Execution updates"
                  hint="Choose whether the execution center refreshes every five seconds when opened."
                  value={prefs.liveUpdates ? "live" : "paused"}
                  options={[
                    ["live", "Live"],
                    ["paused", "Paused"],
                  ]}
                  change={(v) => change({ liveUpdates: v === "live" })}
                />
              </>
            )}
            {active === "notifications" && (
              <>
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
                <p className="py-4 text-xs text-muted-foreground">
                  Reading or dismissing a notification updates the shared
                  workspace inbox.
                </p>
              </>
            )}
            {active === "shortcuts" && (
              <>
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
                <dl className="grid gap-3 py-5 text-sm">
                  {[
                    ["Undo", "Ctrl / ⌘ Z"],
                    ["Copy selected nodes", "Ctrl / ⌘ C"],
                    ["Paste", "Ctrl / ⌘ V"],
                    ["Pan canvas", "Space + drag"],
                  ].map(([label, key]) => (
                    <div
                      key={label}
                      className="flex gap-2 items-center justify-between"
                    >
                      <dt>{label}</dt>
                      <dd>
                        <kbd className="rounded bg-muted border px-2 py-1 text-xs">
                          {key}
                        </kbd>
                      </dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
            {active === "security" && (
              <>
                <div className="py-5 text-sm space-y-2">
                  <h3>Workspace access</h3>
                  <p className="text-muted-foreground">
                    {local
                      ? "Local mode · This web workspace is open without a token."
                      : "Protected mode · Web requests require a valid API token."}{" "}
                    Access mode is managed on the server.
                  </p>
                  <Link className="underline" href="/credentials">
                    Manage credentials
                  </Link>
                </div>
                <Preference
                  title="Recent searches"
                  hint="Save the last six selected resource labels or run IDs in this browser. Turning this off clears the list."
                  value={prefs.rememberSearches ? "on" : "off"}
                  options={[
                    ["on", "Remember selections"],
                    ["off", "Do not remember"],
                  ]}
                  change={(v) => {
                    change({ rememberSearches: v === "on" });
                    if (v === "off") clearLocal("searches");
                  }}
                />
              </>
            )}
            {active === "data" && <DataSettings theme={theme} apply={apply} />}
          </fieldset>
        </div>
      </div>
    </section>
  );
}
