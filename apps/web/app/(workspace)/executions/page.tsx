import Executions from "../../../features/executions/Executions";
import { readView } from "../../../features/executions/views";

export const metadata = { title: "Executions" };

export default async function Page({ searchParams }: PageProps<"/executions">) {
  const params = await searchParams;
  const view = readView(params);
  return <Executions key={JSON.stringify(view)} initial={view} />;
}
