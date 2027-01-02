import { defineCredential, defineNode } from "@workflow/sdk";
import { integrationDefinition } from "../core/integration-definition";
import { valueMode } from "../core/node-property";
import { invalid, validCredentialId } from "../core/validation";

const upload = { key: "operation", values: ["upload"] };
export const driveNode = defineNode({
  type: "googleDrive",
  name: "Google Drive",
  version: 1,
  ports: ["out"],
  http: "authenticated",
  credentials: [
    defineCredential({
      type: "google.drive",
      version: 1,
      name: "Google Drive",
      kind: "googleOAuth",
      oauthAction: "googleDrive",
    }),
  ],
  properties: [
    {
      key: "credentialId",
      type: "string",
      label: "Google Drive account",
      default: "",
      required: true,
    },
    {
      key: "operation",
      type: "select",
      label: "Operation",
      default: "search",
      options: {
        search: "Search by name",
        upload: "Upload file",
        download: "Download file",
        rename: "Rename file",
      },
    },
    {
      key: "fileId",
      type: "string",
      label: "File ID",
      default: "",
      when: { key: "operation", values: ["rename", "download"] },
    },
    {
      key: "name",
      type: "string",
      label: "File name",
      default: "",
      when: { key: "operation", values: ["search", "upload", "rename"] },
      help: "Search by partial name or leave blank to list the first 50 files. Uploads can inherit the input file name.",
    },
    {
      ...valueMode,
      type: "select",
      key: "valueMode",
      default: "fixed",
      when: upload,
    },
    {
      key: "value",
      label: "Text or file",
      type: "string",
      default: "",
      multiline: true,
      expressionMode: "valueMode",
      when: upload,
      help: "Enter text or reference a file object. Maximum 24 KiB.",
    },
  ],
});
export const driveDefinition = integrationDefinition(driveNode, {
  category: "integrations",
  color: "#4285f4",
  hint: "Only files opened with or created by this app are accessible. Downloads exclude native Google documents.",
  validate(c) {
    if (!validCredentialId(c.credentialId))
      invalid("Choose a Google Drive account.");
    if (
      ["download", "rename"].includes(c.operation) &&
      !/^[-\w]{1,160}$/.test(c.fileId || "")
    )
      invalid("Enter a Drive file ID.");
    if (c.operation === "rename" && !c.name.trim())
      invalid("Enter a file name.");
    if (c.name.length > 128 || /[\p{Cc}\p{Cf}]/u.test(c.name))
      invalid("Use a file name up to 128 characters.");
  },
});
