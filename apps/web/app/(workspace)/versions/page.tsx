import { VersionHistory } from "../../../features/versions/VersionHistory";

export const metadata = { title: "Version history" };
export default async function Versions({
  searchParams,
}: PageProps<"/versions">) {
  const { workflow, version, node } = await searchParams;
  return typeof workflow === "string" ? (
    <VersionHistory
      key={JSON.stringify([workflow, version, node])}
      workflowId={workflow}
      targetVersion={typeof version === "string" ? Number(version) : undefined}
      targetNode={typeof node === "string" ? node : undefined}
    />
  ) : (
    <p role="alert">Choose a workflow from the library.</p>
  );
}
