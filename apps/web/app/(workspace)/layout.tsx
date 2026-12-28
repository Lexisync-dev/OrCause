import type { ReactNode } from "react";
import { WorkspaceShell } from "../../components/layout/WorkspaceShell";
import { NotificationBell } from "../../features/notifications/Notifications";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <WorkspaceShell bell={<NotificationBell />}>{children}</WorkspaceShell>
  );
}
