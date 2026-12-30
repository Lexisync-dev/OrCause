import { codeModes, isCodeMode, maxCodeBytes } from "@workflow/types";
import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";
export const codeDefinition: NodeDefinition = {
  type: "code",
  name: "Code",
  category: "transformations",
  color: "#df862e",
  version: 1,
  ports: ["out"],
  defaults: { mode: "once", source: "return $json;" },
  properties: [
    { key: "mode", label: "Run mode", options: codeModes },
    {
      key: "source",
      label: "JavaScript",
      multiline: true,
      help: "Return a JSON value. $json contains the input.",
    },
  ],
  hint: "Run JavaScript in an isolated runner. No network, files or credentials.",
  validate({ source, mode }) {
    if (!isCodeMode(mode)) invalid("Choose a supported Code execution mode.");
    if (
      !source.trim() ||
      new TextEncoder().encode(source).length > maxCodeBytes
    )
      invalid("Enter JavaScript up to 16 KiB.");
  },
};
