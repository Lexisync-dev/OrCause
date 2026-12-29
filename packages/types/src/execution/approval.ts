export type ApprovalDecision = {
  decision: "approved" | "rejected";
  decidedBy: string;
  decidedAt: string;
  comment: string;
};
