import type { PlaygroundKind } from "@workflow/contracts";

// Shared by React Flow and geometry calculations before the first measurement.
// Round leading edges start a flow. Terminals close it on the trailing edge.
const frames = {
  manual: [196, 80, "40px 12px 12px 40px"],
  webhook: [224, 94, "47px 14px 14px 47px"],
  schedule: [218, 90, "45px 20px 20px 45px"],
  errorTrigger: [216, 86, "43px 6px 6px 43px"],
  respondToWebhook: [238, 92, "12px 32px 32px 4px"],
  stopAndError: [212, 82, "6px 22px 22px 6px"],
  output: [184, 80, "10px 40px 40px 10px"],
  httpRequest: [232, 96, "10px"],
  wait: [192, 84, "42px"],
  set: [204, 88, "12px"],
  text: [198, 84, "6px 14px 14px 6px"],
  dateTime: [210, 90, "16px 16px 8px 8px"],
  math: [190, 82, "8px"],
  condition: [222, 96, "14px 32px 32px 14px"],
  switch: [244, 104, "10px 24px 24px 10px"],
  loopOverItems: [238, 100, "28px 12px"],
  join: [232, 98, "24px 10px 10px 24px"],
  append: [242, 96, "18px 6px 6px 18px"],
  merge: [206, 84, "32px 10px 10px 32px"],
  groupBy: [218, 94, "18px 18px 8px 8px"],
  flatten: [202, 82, "8px 8px 16px 16px"],
  aggregate: [224, 96, "8px 18px"],
  removeDuplicates: [236, 90, "14px 6px"],
  limit: [186, 82, "6px 12px"],
  sort: [188, 86, "12px 6px"],
  filter: [200, 86, "18px 8px"],
  splitOut: [212, 92, "8px 18px 18px 8px"],
} satisfies Record<PlaygroundKind, [number, number, string]>;

export function nodeDesign(kind: PlaygroundKind = "set", ports = 1) {
  const [width, base, borderRadius] = frames[kind];
  return { width, height: Math.max(base, ports * 28), borderRadius };
}
