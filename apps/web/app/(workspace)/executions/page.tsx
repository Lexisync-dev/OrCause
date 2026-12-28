import { readPeriod } from "../../../features/analytics/report";
import Executions from "../../../features/executions/Executions";
import { linkedFilters } from "../../../features/executions/feed";

export const metadata = { title: "Executions" };

export default async function Page({ searchParams }: PageProps<"/executions">) {
  const params = await searchParams;
  const period = readPeriod(params);
  const filters = linkedFilters(params);
  return (
    <Executions
      key={JSON.stringify([period, filters])}
      initialPeriod={period}
      initialFilters={filters}
    />
  );
}
