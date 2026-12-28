import Dependencies from "../../../features/dependencies/Dependencies";

export const metadata = { title: "Dependencies" };

export default async function Page({
  searchParams,
}: PageProps<"/dependencies">) {
  const { impact } = await searchParams;
  return (
    <Dependencies
      key={String(impact)}
      initial={typeof impact === "string" ? impact : undefined}
    />
  );
}
