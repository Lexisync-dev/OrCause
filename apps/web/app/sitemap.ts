import type { MetadataRoute } from "next";
import { origin } from "../features/marketing/metadata";
import { pages } from "../lib/public-site";
export default function sitemap(): MetadataRoute.Sitemap {
  return pages.map((page) => ({ url: new URL(page.path, origin).href }));
}
