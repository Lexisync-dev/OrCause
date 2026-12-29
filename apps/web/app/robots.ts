import type { MetadataRoute } from "next";
import { origin } from "../features/marketing/metadata";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/orcause", "/_next/static/"],
      disallow: ["/", "/orcause/events"],
    },
    sitemap: new URL("/sitemap.xml", origin).href,
  };
}
