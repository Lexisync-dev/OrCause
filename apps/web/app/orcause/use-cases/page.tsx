import type { Metadata } from "next";
import s from "../../../features/marketing/styles/site.module.css";
import { Gallery } from "../../../features/marketing/templates/Gallery";
import { publicTemplates } from "../../../features/marketing/templates/public-templates";
export const metadata: Metadata = {
  title: { absolute: "Workflow templates | orCause" },
  description:
    "Explore sample calculations for order routing, project estimates and fulfillment. Open a built-in workflow in the orCause workspace.",
};
export default function Page() {
  return (
    <div className={s.subpage}>
      <h1>Workflow templates</h1>
      <p>
        Pick a workflow, change the sample input and see how the result changes
        before opening it in your workspace.
      </p>
      <Gallery templates={publicTemplates()} />
    </div>
  );
}
