import Settings from "../../../features/settings/Settings";
import { isLocal } from "../../../lib/environment";

export const metadata = { title: "Settings" };

export default async function Page({ searchParams }: PageProps<"/settings">) {
  const { section } = await searchParams;
  return (
    <Settings
      local={isLocal()}
      section={typeof section === "string" ? section : "general"}
    />
  );
}
