import { CredentialManager } from "../../../features/credentials/CredentialManager";

export const metadata = { title: "Credentials" };

export default async function CredentialsPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; oauth?: string }>;
}) {
  const { id, oauth } = await searchParams;
  const selected =
    typeof id === "string" && /^[a-f0-9-]{36}$/i.test(id) ? id : "";
  return (
    <CredentialManager
      result={oauth === "connected" || oauth === "failed" ? oauth : undefined}
      key={selected}
      selected={selected}
    />
  );
}
