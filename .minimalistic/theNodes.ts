import { WorkflowEngine, type WorkflowNode } from "./theEngine";

export const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export const nodes: WorkflowNode[] = [
  {
    id: "A",
    dependencies: [],
    execute: () => sleep(1000),
  },
  {
    id: "B",
    dependencies: ["A"],
    execute: () => sleep(2000),
  },
  {
    id: "C",
    dependencies: ["A"],
    execute: () => sleep(3000),
  },
  {
    id: "D",
    dependencies: ["B", "C"],
    execute: () => sleep(1000),
  },
];

const engine = new WorkflowEngine();

engine.run(nodes).catch(console.error);
