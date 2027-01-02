import {
  type CredentialMetadata,
  type GoogleService,
  googleServices,
} from "@workflow/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@workflow/ui";
import { Calendar, HardDrive, Inbox, Mail, Table2 } from "lucide-react";

const permissions = [
  {
    service: "gmail",

    label: "Gmail",
    icon: Mail,
    description: "Send email as this account.",
  },
  {
    service: "sheets",

    label: "Google Sheets",
    icon: Table2,
    description: "Read and edit all spreadsheets this account can access.",
  },
  {
    service: "drive",
    label: "Google Drive",
    icon: HardDrive,
    description: "Manage files created or opened with this app.",
  },
  {
    service: "gmailMetadata",
    label: "Gmail metadata",
    icon: Inbox,
    description: "Watch incoming message IDs and labels. No message bodies.",
  },
  {
    service: "calendar",
    label: "Google Calendar",
    icon: Calendar,
    description: "Read accessible calendars and events.",
  },
] as const satisfies readonly {
  service: GoogleService;

  label: string;
  icon: typeof Mail;
  description: string;
}[];

function grantedService(row: CredentialMetadata, service: GoogleService) {
  return (
    row.kind === "googleOAuth" &&
    row.oauth?.provider === "google" &&
    row.oauth.scopes.includes(googleServices[service])
  );
}
export function googleAccess(row: CredentialMetadata) {
  return [
    "Verified email",
    ...permissions
      .filter((p) => grantedService(row, p.service))
      .map((p) => p.label),
  ].join(" · ");
}

export function GoogleConnection({ row }: { row?: CredentialMetadata }) {
  const form = (
    <form
      method="post"
      action="/oauth/start/google"
      className="grid w-full min-w-0 gap-3"
    >
      {row && (
        <>
          <input type="hidden" name="credentialId" value={row.id} />
          <input type="hidden" name="revision" value={row.revision} />
        </>
      )}
      <fieldset className="grid min-w-0 gap-2 @container">
        <legend className="sr-only">Google services</legend>
        <div className="grid gap-2 @lg:grid-cols-2">
          {permissions.map(({ service, label, description, icon: Icon }) => {
            const granted = !!row && grantedService(row, service);
            return (
              <label
                key={service}
                className="flex items-start gap-3 rounded-md border p-3 text-sm has-checked:border-primary/60 has-checked:bg-primary/5 has-focus-visible:ring-2 has-enabled:cursor-pointer has-enabled:hover:bg-muted"
              >
                <Icon
                  aria-hidden
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                />
                <span className="flex-1 font-medium">
                  {label}
                  <span className="mt-1 block text-xs font-normal leading-relaxed text-muted-foreground">
                    {description}
                  </span>
                </span>
                {granted && (
                  <span className="text-xs text-success">Granted</span>
                )}
                <input
                  type="checkbox"
                  aria-label={label}
                  className="mt-1 size-4 accent-primary"
                  name="service"
                  value={service}
                  defaultChecked={granted}
                  disabled={granted}
                />
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex-1 text-xs text-muted-foreground">
          {row
            ? "Existing permissions stay enabled for linked workflows."
            : "Leave all unchecked for email verification only."}
        </p>
        <Button type="submit" size="sm">
          {row ? "Reconnect Google" : "Connect Google"}
        </Button>
      </div>
    </form>
  );
  if (!row) return form;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Manage Google access
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogTitle>Google permissions</DialogTitle>
        <DialogDescription className="break-words">
          Reconnect {row.oauth?.account} to renew access or add services to this
          connection.
        </DialogDescription>
        {form}
      </DialogContent>
    </Dialog>
  );
}
