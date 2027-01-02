import { type GoogleAction, supportsGoogleAction } from "@workflow/contracts";
import { Choice, ChoiceOption, Label } from "@workflow/ui";
import Link from "next/link";
import { useCredentials } from "../../../lib/query/resources";
export function GoogleAccount({
  kind,
  id,
  select,
}: {
  kind: GoogleAction;
  id: string;
  select: (id: string) => void;
}) {
  const vault = useCredentials();
  const accounts = vault.data?.enabled
    ? vault.data.credentials.filter(
        (c) => !c.revokedAt && supportsGoogleAction(c, kind),
      )
    : [];
  const service =
    kind === "driveTrigger"
      ? "Google Drive"
      : kind === "gmailTrigger"
        ? "Gmail"
        : kind === "googleDrive"
          ? "Google Drive"
          : kind === "googleSheets"
            ? "Google Sheets"
            : "Gmail";
  return (
    <div className="grid gap-2 min-w-0">
      <div className="flex items-center justify-between">
        <Label htmlFor="setting-credentialId">{service} account</Label>
        <Link href="/credentials" target="_blank" className="text-xs underline">
          Manage ↗
        </Link>
      </div>
      <Choice
        id="setting-credentialId"
        value={id}
        onValueChange={select}
        className="w-full"
      >
        <ChoiceOption value="">Choose an account</ChoiceOption>
        {id && !accounts.some((c) => c.id === id) && (
          <ChoiceOption value={id} disabled>
            Unavailable account
          </ChoiceOption>
        )}
        {accounts.map((c) => (
          <ChoiceOption key={c.id} value={c.id}>
            {c.name}
          </ChoiceOption>
        ))}
      </Choice>
      {vault.isError ? (
        <p role="alert">Could not load accounts.</p>
      ) : (
        vault.data &&
        !accounts.length && (
          <p className="text-xs text-muted-foreground">
            Select {service} under Google OAuth in Credentials to grant access.
            You can also add it to an existing Google connection.
          </p>
        )
      )}
    </div>
  );
}
