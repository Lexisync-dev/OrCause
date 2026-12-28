export type NoticeAction = "read" | "unread" | "dismiss" | "all";
export type WorkspaceNotice = {
  id: string;
  at: string;
  title: string;
  detail: string;
  severity: "error" | "warning" | "info";
  read: boolean;
  workflowId?: string;
  run?: string;
  node?: string;
  version?: number;
  latest?: boolean;
};
export type NoticeFeed = {
  items: WorkspaceNotice[];
  unread: number;
  important: number;
  total: number;
};
