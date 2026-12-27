export const motionTiming = {
  exit: 0.12,
  fast: 0.14,
  enter: 0.18,
  arrange: 0.26,
} as const;

export const motionPresets = {
  layout: { type: "spring", visualDuration: motionTiming.enter, bounce: 0 },
  feedback: { type: "spring", visualDuration: 0.16, bounce: 0.1 },
  enter: { duration: motionTiming.enter, ease: "easeOut" },
  exit: { duration: motionTiming.exit, ease: "easeIn" },
  instant: { duration: 0 },
} as const;
