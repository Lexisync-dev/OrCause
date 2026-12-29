import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Tour } from "../../../features/marketing/features/Tour";
import { Closing } from "../../../features/marketing/hero/Closing";
import { pageMetadata } from "../../../features/marketing/metadata";
import s from "../../../features/marketing/styles/site.module.css";

export const metadata = pageMetadata(
  "features",
  "Try field mapping, retry delays and execution traces. See how orCause runs published workflows and recovers from interruptions.",
);
export default function FeaturesPage() {
  return (
    <>
      <div className={s.subpage}>
        <h1>Inside a workflow</h1>
        <p>
          Map the input, decide what happens on failure, and follow a run
          through every branch. Try each step with sample data.
        </p>
        <Tour />
        <section className={s.reference}>
          <h2>From draft to worker</h2>
          <div>
            <article>
              <h3>Test a draft</h3>
              <p>
                Check local steps with temporary data. Graphs that call external
                services require a published run.
              </p>
              <Link href="/orcause/docs/quickstart">
                Run the starter <ArrowUpRight size={15} />
              </Link>
            </article>
            <article>
              <h3>Publish a version</h3>
              <p>
                Lock a version for workers to execute. Keep editing the next
                draft while existing runs use their original graph.
              </p>
              <Link href="/orcause/docs/api">
                Start a run by API <ArrowUpRight size={15} />
              </Link>
            </article>
            <article>
              <h3>Resume after a pause</h3>
              <p>
                A Wait step stores its deadline in PostgreSQL. The scheduler
                resumes the run using the saved results.
              </p>
              <Link href="/orcause/docs/scheduling">
                Schedule a workflow <ArrowUpRight size={15} />
              </Link>
            </article>
          </div>
        </section>
      </div>
      <Closing />
    </>
  );
}
