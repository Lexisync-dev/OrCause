import {
  type CredentialMetadata,
  type GoogleService,
  supportsGoogleAction,
} from "@workflow/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@workflow/ui";
import { Mail, Table2 } from "lucide-react";

const permissions = [
  {
    service: "gmail",
    kind: "gmailSend",
    label: "Gmail",
    icon: Mail,
    description: "Send email as this account.",
  },
  {
    service: "sheets",
    kind: "googleSheets",
    label: "Google Sheets",
    icon: Table2,
    description: "Read and edit all spreadsheets this account can access.",
  },
] as const satisfies readonly {
  service: GoogleService;
  kind: Parameters<typeof supportsGoogleAction>[1];
  label: string;
  icon: typeof Mail;
  description: string;
}[];

export function googleAccess(row: CredentialMetadata) {
  return [
    "Verified email",
    ...permissions
      .filter((p) => supportsGoogleAction(row, p.kind))
      .map((p) => p.label),
  ].join(" · ");
}

export function GoogleConnection({ row }: { row?: CredentialMetadata }) {
  const form = (
    <form method="post" action="/oauth/start/google" className="grid gap-4">
      {row && (
        <>
          <input type="hidden" name="credentialId" value={row.id} />
          <input type="hidden" name="revision" value={row.revision} />
        </>
      )}
      <fieldset className="grid min-w-0 gap-2 @container">
        <legend className="sr-only">Google services</legend>
        <div className="grid gap-2 @lg:grid-cols-2">
          {permissions.map(
            ({ service, kind, label, description, icon: Icon }) => {
              const granted = !!row && supportsGoogleAction(row, kind);
              return (
                <label
                  key={service}
                  className="flex items-start gap-3 rounded-md border p-3 text-sm has-checked:border-primary/60 has-checked:bg-muted/40 has-enabled:cursor-pointer has-enabled:hover:bg-muted"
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
                    <>
                      <input type="hidden" name="service" value={service} />
                      <span className="text-xs text-success">Granted</span>
                    </>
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
            },
          )}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex-1 text-xs text-muted-foreground">
          {row
            ? "Existing permissions stay enabled for linked workflows."
            : "Leave both unchecked to verify your email only."}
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
      <DialogContent>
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
