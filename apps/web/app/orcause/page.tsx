import { Deployment } from "../../features/marketing/deployment/Deployment";
import { AutomationExamples } from "../../features/marketing/examples/AutomationExamples";
import { Closing } from "../../features/marketing/hero/Closing";
import { pageMetadata } from "../../features/marketing/metadata";
import { directory } from "../../features/marketing/nodes/directory-data";
import { NodeDirectory } from "../../features/marketing/nodes/NodeDirectory";
import { FulfillmentDemo } from "../../features/marketing/playground/FulfillmentDemo";
import s from "../../features/marketing/styles/site.module.css";
import { fulfillment } from "../../features/marketing/templates/public-templates";
export const metadata = pageMetadata(
  "home",
  "Follow an order through a branching workflow. Inspect data, explore ready-to-use templates and self-host orCause.",
);
export default function Page() {
  return (
    <>
      <FulfillmentDemo template={fulfillment()} />
      <AutomationExamples />
      <section className={s.section}>
        <h2>Find the right node</h2>
        <NodeDirectory nodes={directory()} preview />
      </section>
      <Deployment />
      <Closing />
    </>
  );
}
