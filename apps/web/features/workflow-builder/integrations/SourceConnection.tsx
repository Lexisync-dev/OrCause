import type { CredentialKind } from "@workflow/contracts";
import { Choice, ChoiceOption, Label } from "@workflow/ui";
import Link from "next/link";
import { useCredentials } from "../../../lib/query/resources";
export function SourceConnection({
  provider,
  id,
  onChange,
}: {
  provider: CredentialKind;
  id: string;
  onChange: (id: string) => void;
}) {
  const vault = useCredentials();
  const choices =
    vault.data?.credentials.filter(
      (c) => c.kind === provider && !c.revokedAt,
    ) ?? [];
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between">
        <Label htmlFor="setting-credentialId">Connection</Label>
        <Link href="/credentials" target="_blank" className="text-xs underline">
          Manage ↗
        </Link>
      </div>
      <Choice id="setting-credentialId" value={id} onValueChange={onChange}>
        <ChoiceOption value="">Choose connection</ChoiceOption>
        {id && !choices.some((c) => c.id === id) && (
          <ChoiceOption value={id} disabled>
            Unavailable connection
          </ChoiceOption>
        )}
        {choices.map((c) => (
          <ChoiceOption key={c.id} value={c.id}>
            {c.name}
          </ChoiceOption>
        ))}
      </Choice>
      {vault.error && <small role="alert">Could not load connections.</small>}
    </div>
  );
}
