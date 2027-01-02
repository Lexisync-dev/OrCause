import { expect, test } from "bun:test";
import { graphIssues } from "@workflow/contracts";
import { templates } from "../features/templates/catalog";
import { serialize } from "../features/workflow-builder/model/graph";

for (const t of templates)
  test(`${t.create().name} creates independent valid graphs`, () => {
    const draft = t.create();
    for (const n of draft.nodes)
      if (
        n.data.kind === "redisTrigger" ||
        n.data.kind === "redis" ||
        n.data.kind === "mongodb" ||
        n.data.kind === "mysql" ||
        n.data.kind === "postgres" ||
        n.data.kind === "mongodbTrigger" ||
        n.data.kind === "mysqlTrigger" ||
        n.data.kind === "postgresTrigger"
      ) {
        expect(n.data.config.credentialId).toBe("");
        n.data.config.credentialId = crypto.randomUUID();
      } else if (n.data.kind === "github") {
        expect(n.data.config.repository).toBe("");
        expect(n.data.config.credentialId).toBe("");
        expect(graphIssues(serialize(draft)).length).toBeGreaterThan(0);
        Object.assign(n.data.config, {
          credentialId: crypto.randomUUID(),
          repository: "org/project",
        });
      } else if (n.data.kind === "slackSend") {
        expect(n.data.config.credentialId).toBe("");
        expect(n.data.config.channel).toBe("");
        expect(graphIssues(serialize(draft)).length).toBeGreaterThan(0);
        Object.assign(n.data.config, {
          credentialId: crypto.randomUUID(),
          channel: "C01234567",
        });
      }
    expect(graphIssues(serialize(draft))).toEqual([]);
    expect(draft.nodes[0].data.kind).toBe(
      t.id === "notion-watch"
        ? "notionTrigger"
        : t.id === "redis-watch"
          ? "redisTrigger"
          : t.id === "mongodb-watch"
            ? "mongodbTrigger"
            : t.id === "mysql-watch"
              ? "mysqlTrigger"
              : t.id === "postgres-watch"
                ? "postgresTrigger"
                : "manual",
    );
    draft.nodes.pop();
    expect(t.create().nodes.length).toBeGreaterThan(draft.nodes.length);
  });
