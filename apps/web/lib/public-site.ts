// Only explicit, static marketing content belongs on the anonymous side of the proxy.
export const guides = {
  quickstart: "Run your first workflow",
  expressions: "Map fields with expressions",
  webhooks: "Receive a webhook",
  http: "Connect an HTTP API",
  scheduling: "Schedule and pause work",
  recovery: "Handle failures and retries",
  api: "Start and inspect a run by API",
  installation: "Self-host orCause",
} as const;
export type GuideId = keyof typeof guides;
export const guideIds = Object.keys(guides) as GuideId[];

export const pages = [
  { key: "home", path: "/orcause", title: "Workflow automation for engineers" },
  {
    key: "features",
    path: "/orcause/features",
    title: "Workflow automation features",
  },
  {
    key: "integrations",
    path: "/orcause/integrations",
    title: "API and webhook integrations",
  },
  { key: "templates", path: "/orcause/use-cases", title: "Workflow templates" },
  { key: "nodes", path: "/orcause/nodes", title: "Workflow node library" },
  { key: "docs", path: "/orcause/docs", title: "Developer documentation" },
  ...guideIds.map((slug) => ({
    key: slug,
    path: `/orcause/docs/${slug}`,
    title: guides[slug],
  })),
] as const;

export const publicReads = new Set([
  "/robots.txt",
  "/sitemap.xml",
  ...pages.flatMap(({ key, path }) => [path, `/orcause/share/${key}`]),
]);

export const conversionEvents = [
  "page_view",
  "demo_started",
  "demo_completed",
  "example_run",
  "graph_opened",
  "builder_clicked",
  "template_clicked",
  "setup_copied",
] as const;
export type Conversion = (typeof conversionEvents)[number];
export const logConversions =
  process.env.NEXT_PUBLIC_ORCAUSE_CONVERSIONS === "1";
export const eventPath = "/orcause/events";
