import { Button, Input, toast } from "@workflow/ui";
import { Download } from "lucide-react";
import {
  defaults,
  type Preferences,
  usePreferences,
} from "../../lib/stores/preferences";
import { clearGroup, type localGroups, preferenceFile, readFile } from "./data";

export function clearLocal(group: keyof typeof localGroups) {
  try {
    clearGroup(group, localStorage);
    window.dispatchEvent(new Event("storage"));
    toast.success("Local data cleared.");
  } catch {
    toast.error(
      "Could not clear local data. Check browser storage permissions.",
    );
  }
}
export function DataSettings({
  theme,
  apply,
}: {
  theme?: string;
  apply: (prefs: Preferences, theme: string) => void;
}) {
  const prefs = usePreferences();
  return (
    <>
      <div className="space-y-3 py-5 text-sm">
        <h3 className="font-medium">Transfer preferences</h3>
        <p className="text-muted-foreground">
          Includes your theme and settings. Workflows, credentials, saved views
          and search history stay here.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            const link = document.createElement("a");
            link.href = URL.createObjectURL(
              new Blob([preferenceFile(prefs, theme)], {
                type: "application/json",
              }),
            );
            link.download = "workflow-preferences.json";
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
          }}
        >
          <Download />
          Export preferences
        </Button>
        <label htmlFor="preference-file" className="grid grid-cols-1 gap-2">
          Import preferences
          <Input
            id="preference-file"
            type="file"
            accept="application/json,.json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                if (f.size > 16384) throw Error();
                const data = readFile(await f.text());
                if (
                  window.confirm(
                    "Replace preferences in this browser, including autosave and search history settings?",
                  )
                )
                  apply(data.preferences, data.theme);
              } catch {
                toast.error(
                  "Choose a valid workflow preferences JSON file under 16 KB.",
                );
              }
            }}
          />
        </label>
      </div>
      <div className="space-y-3 py-5 text-sm">
        <h3 className="font-medium">Clear local data</h3>
        <p className="text-muted-foreground">
          These changes only affect this browser. Recovery drafts and server
          records are preserved.
        </p>
        <div className="flex gap-2 flex-wrap">
          {(
            [
              ["searches", "Recent searches"],
              ["templates", "Template activity and favorites"],
              ["views", "Workflow and execution views"],
            ] as const
          ).map(([group, title]) => (
            <Button
              key={group}
              variant="outline"
              size="sm"
              className="min-w-0 max-w-full whitespace-normal h-auto text-left"
              onClick={() => {
                if (
                  window.confirm(
                    `Clear ${title.toLowerCase()} from this browser?`,
                  )
                )
                  clearLocal(group);
              }}
            >
              {title}
            </Button>
          ))}
        </div>
      </div>
      <div className="py-5">
        <Button
          variant="outline"
          onClick={() => {
            if (
              window.confirm("Restore default settings and the device theme?")
            )
              apply(defaults, "system");
          }}
        >
          Reset preferences
        </Button>
      </div>
    </>
  );
}
