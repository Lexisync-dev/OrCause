import type { PlaygroundKind } from "@workflow/contracts";
import { isTrigger } from "@workflow/node-definitions";

// React Flow measures the whole frame. Handles attach only to the icon face.
export const faceSize = 88;
export const captionHeight = 48;

export function nodeDesign(kind: PlaygroundKind = "set", ports = 1) {
  const faceHeight = Math.max(faceSize, ports * 28);
  return {
    width: 160,
    height: faceHeight + captionHeight,
    faceHeight,
    borderRadius: isTrigger(kind) ? "44px 16px 16px 44px" : "16px",
  };
}
