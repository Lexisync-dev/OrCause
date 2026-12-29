import { socialPreview } from "../../../../features/marketing/SocialPreview";
import { pages } from "../../../../lib/public-site";
export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() {
  return pages.map(({ key }) => ({ key }));
}
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string }> },
) {
  const { key } = await params;
  const page = pages.find((p) => p.key === key);
  return page ? socialPreview(page.title) : new Response(null, { status: 404 });
}
