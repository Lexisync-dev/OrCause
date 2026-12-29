import { LOCAL_WORKSPACE_ID } from "@workflow/database";
import type { EntityManager } from "typeorm";

export async function canReview(
  manager: EntityManager,
  userId: string,
  lock = false,
) {
  const rows = await manager.query(
    `SELECT 1 FROM workspace_members WHERE workspace_id=$1 AND user_id=$2
       AND role IN ('owner','editor') ${lock ? "FOR SHARE" : ""}`,
    [LOCAL_WORKSPACE_ID, userId],
  );
  return rows.length === 1;
}
