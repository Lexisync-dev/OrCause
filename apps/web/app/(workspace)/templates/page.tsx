import TemplateGallery from "../../../features/templates/TemplateGallery";

export const metadata = { title: "Templates" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const { id } = await searchParams;
  return <TemplateGallery selected={typeof id === "string" ? id : undefined} />;
}
