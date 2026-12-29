import type { Metadata } from "next";
import { pages } from "../../lib/public-site";

export const origin = new URL(
  process.env.ORCAUSE_PUBLIC_ORIGIN || "http://localhost:3000",
);
if (
  !["https:", "http:"].includes(origin.protocol) ||
  origin.username ||
  origin.password ||
  origin.pathname !== "/" ||
  origin.search ||
  origin.hash
)
  throw new Error(
    "Configure ORCAUSE_PUBLIC_ORIGIN as a site origin without a path or credentials.",
  );

export function pageMetadata(
  key: (typeof pages)[number]["key"],
  description: string,
): Metadata {
  const page = pages.find((p) => p.key === key);
  if (!page) throw new Error("Unknown public page");
  const url = new URL(page.path, origin);
  const title =
    key === "home" ? `orCause | ${page.title}` : `${page.title} | orCause`;
  const image = {
    url: new URL(`/orcause/share/${key}`, origin),
    width: 1200,
    height: 630,
    alt: title,
  };
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      siteName: "orCause",
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
