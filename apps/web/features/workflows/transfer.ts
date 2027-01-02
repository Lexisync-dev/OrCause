import {
  CreateWorkflowSchema,
  type PlaygroundDraft,
} from "@workflow/contracts";
import { connectorKinds } from "@workflow/node-definitions";
import { fromDraft, restore, toDraft } from "../workflow-builder/model/graph";

export { portable } from "@workflow/contracts";
export function parseTransfer(text: string) {
  const file = JSON.parse(text);
  if (file?.format !== "workflow/v1")
    throw Error("Unsupported workflow format");
  const draft = CreateWorkflowSchema.parse(file.draft) as PlaygroundDraft;
  const slots: string[] = [];
  for (const n of draft.nodes) {
    if (n.config.credentialId) {
      if (
        n.config.credentialId !== "@choose" ||
        ![
          "github",
          "githubTrigger",
          ...connectorKinds,
          "redis",
          "mongodb",
          "mysql",
          "postgres",
          "redisTrigger",
          "rabbitmqTrigger",
          "kafkaTrigger",
          "telegramTrigger",
          "s3Trigger",
          "mongodbTrigger",
          "mysqlTrigger",
          "postgresTrigger",
          "driveTrigger",
          "gmailTrigger",
          "sheetsTrigger",
          "googleDrive",
          "googleSheets",
          "gmailSend",
          "slackSend",
          "httpRequest",
          "webhook",
          "waitForWebhook",
        ].includes(n.kind)
      )
        throw Error("Unexpected credential");
      slots.push(n.id);
      n.config.credentialId = "";
    }
    if (
      n.config.sourceWorkflowId ||
      (n.kind === "subWorkflow" && n.config.versionId)
    )
      throw Error("Unexpected workflow link");
  }
  return { draft: toDraft(restore(JSON.stringify(fromDraft(draft)))), slots };
}
export function remap(
  { draft, slots }: ReturnType<typeof parseTransfer>,
  choices: Map<string, string>,
) {
  return {
    ...draft,
    nodes: draft.nodes.map((n) => {
      if (!slots.includes(n.id)) return n;
      const credentialId = choices.get(n.id);
      if (!credentialId) throw Error("Choose each credential first");
      return { ...n, config: { ...n.config, credentialId } };
    }),
  };
}
