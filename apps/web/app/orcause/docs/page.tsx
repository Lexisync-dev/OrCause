import { GuideIndex } from "../../../features/marketing/docs/GuideIndex";
import { articles } from "../../../features/marketing/docs/guides";
import { pageMetadata } from "../../../features/marketing/metadata";
import s from "../../../features/marketing/styles/site.module.css";
import { guideIds } from "../../../lib/public-site";
export const metadata = pageMetadata(
  "docs",
  "Build and operate orCause workflows. Read step-by-step guides for expressions, webhooks, HTTP, scheduling, recovery, the run API and deployment.",
);
export default function Documentation() {
  return (
    <div className={s.subpage}>
      <h1>Developer guides</h1>
      <p>
        Run your first order, connect a service or troubleshoot a failed step.
      </p>
      <GuideIndex
        entries={guideIds.map((slug) => ({
          slug,
          summary: articles[slug].summary,
          headings: articles[slug].sections.map((s) => s.heading),
        }))}
      />
    </div>
  );
}
