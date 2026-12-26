export type WorkflowNode = {
  id: string;
  dependencies: string[];
  execute: () => Promise<void>;
};

export class WorkflowEngine {
  // the Run funtion takes an array of WorkflowNode objects and executes them in parallel while respecting their dependencies. It uses a modified version of Kahn's algorithm for topological sorting to determine the order of execution.
  async run(nodes: WorkflowNode[]): Promise<void> {
    // Maps to keep track of in-degrees and adjacency list
    const inDegree = new Map<string, number>();
    const adjacency = new Map<string, string[]>();

    // Create a map for quick access to nodes by their ID
    const nodeMap = new Map(nodes.map((node) => [node.id, node]));

    // 1. Initialize the graph
    for (const node of nodes) {
      inDegree.set(node.id, node.dependencies.length);
      adjacency.set(node.id, []);
    }

    // 2. Build adjacency list
    for (const node of nodes) {
      for (const dependency of node.dependencies) {
        if (!nodeMap.has(dependency)) {
          throw new Error(`Unknown node: ${dependency}`);
        }

        adjacency.get(dependency)?.push(node.id);
      }
    }

    // 3. Find nodes with zero dependencies
    let ready = nodes
      .filter((node) => inDegree.get(node.id) === 0)
      .map((node) => node.id);

    let completed = 0;

    // 4. Parallel Kahn's algorithm
    while (ready.length > 0) {
      const nextReady: string[] = [];

      await Promise.all(
        ready.map(async (id) => {
          const node = nodeMap?.get(id);

          console.log(`Starting ${id}`);

          await node.execute();

          console.log(`Completed ${id}`);
          completed++;

          // Release dependent nodes
          for (const child of adjacency?.get(id) ?? {}) {
            const remaining = inDegree?.get(child) - 1;

            inDegree.set(child, remaining);

            if (remaining === 0) {
              nextReady.push(child);
            }
          }
        }),
      );

      ready = nextReady;
    }

    // 5. Detect cycles
    if (completed !== nodes.length) {
      throw new Error("Cycle detected in workflow");
    }

    console.log("Workflow completed successfully");
  }
}
