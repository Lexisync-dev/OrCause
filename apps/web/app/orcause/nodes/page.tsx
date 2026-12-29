import { pageMetadata } from "../../../features/marketing/metadata";
import { directory } from "../../../features/marketing/nodes/directory-data";
import { NodeDirectory } from "../../../features/marketing/nodes/NodeDirectory";
import s from "../../../features/marketing/styles/site.module.css";
export const metadata = pageMetadata(
  "nodes",
  "Explore orCause triggers, integrations, data transformations, flow control and output nodes. Search the same catalog used by the workflow builder.",
);
export default function Page() {
  const nodes = directory();
  return (
    <div className={s.subpage}>
      <h1>Node library</h1>
      <p>
        Explore {nodes.length} building blocks from the workflow editor. Choose
        a node to see its settings and related templates.
      </p>
      <NodeDirectory nodes={nodes} />
    </div>
  );
}
