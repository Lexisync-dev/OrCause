import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Keep custom theme scales overridable by consumer utilities.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      spacing: ["control", "section", "action", "icon"],
      shadow: ["menu", "dialog", "control"],
      text: ["page"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
