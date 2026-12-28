import Analytics from "../../../features/analytics/Analytics";
import { readPeriod } from "../../../features/analytics/report";

export const metadata = { title: "Analytics" };

export default async function Page({ searchParams }: PageProps<"/analytics">) {
  const params = await searchParams;
  const period = readPeriod(params);
  return (
    <Analytics
      period={period}
      compare={params.compare === "1"}
      view={
        params.view === "table" || params.view === "duration"
          ? params.view
          : "runs"
      }
    />
  );
}
