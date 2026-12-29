import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { RequestLab } from "../../../features/marketing/integrations/RequestLab";
import { pageMetadata } from "../../../features/marketing/metadata";
import s from "../../../features/marketing/styles/site.module.css";
export const metadata = pageMetadata(
  "integrations",
  "Connect webhook triggers and HTTP requests. Try an example POST, inspect success and error branches, and learn how credentials work.",
);
export default function Integrations() {
  return (
    <div className={s.subpage}>
      <h1>Connect your APIs</h1>
      <p>
        Turn a webhook into an API call. Change an incoming order, then switch
        the response to see how the workflow handles a failure.
      </p>
      <RequestLab />
      <section className={s.reference}>
        <h2>Connect a live service</h2>
        <div>
          <article>
            <h3>Listen for an event</h3>
            <p>
              Capture a test event before activating the live webhook. Use the
              sender’s event ID to recognize duplicate deliveries.
            </p>
            <Link href="/orcause/docs/webhooks">
              Webhook setup <ArrowUpRight size={15} />
            </Link>
          </article>
          <article>
            <h3>Approve a destination</h3>
            <p>
              Choose the exact method, URL and credential a worker can use. Keep
              secrets in Credentials and send only the fields your API needs.
            </p>
            <Link href="/orcause/docs/http">
              HTTP configuration <ArrowUpRight size={15} />
            </Link>
          </article>
          <article>
            <h3>Handle a failure</h3>
            <p>
              Route errors to a separate output. Before repeating a request,
              check whether the destination already processed it.
            </p>
            <Link href="/orcause/docs/recovery">
              Recovery guide <ArrowUpRight size={15} />
            </Link>
          </article>
        </div>
      </section>
    </div>
  );
}
