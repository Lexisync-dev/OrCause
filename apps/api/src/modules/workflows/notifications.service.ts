import { Inject, Injectable } from "@nestjs/common";
import type { NoticeAction, NoticeFeed } from "@workflow/contracts";
import { localPlayground } from "@workflow/database";
import { DataSource } from "typeorm";
import { dependenciesQuery } from "./queries/dependencies.query";

// Derive metadata only. Pauses disappear on resume and resolved bindings leave the feed.
const events = `WITH bindings AS (${dependenciesQuery}), events AS (
SELECT concat_ws(':','run',r.id,r.status,r.wait_node,r.debug_policy ? 'failed') AS id,
 coalesce(r.finished_at,r.started_at,r.queued_at) AS at,w.name AS title,
 CASE WHEN r.status='waiting' THEN CASE WHEN r.debug_policy ? 'failed' THEN 'Held on failure' ELSE 'Paused before '||r.wait_node END ELSE initcap(r.status::text) END AS detail,
 CASE WHEN r.status='failed' THEN 'error' WHEN r.status='waiting' THEN 'warning' ELSE 'info' END AS severity,
 w.id AS "workflowId",r.id AS run,NULL::text AS node,v.version_no AS version,NULL::boolean AS latest
 FROM workflow_runs r JOIN workflow_versions v ON v.id=r.version_id JOIN workflows w ON w.id=v.workflow_id
 WHERE w.workspace_id=$1 AND w.is_playground AND w.archived_at IS NULL AND
 (r.finished_at IS NOT NULL OR (r.status='waiting' AND r.wait_node=ANY(r.breakpoints)))
 UNION ALL
 SELECT 'approval:'||a.id, a.requested_at, w.name, 'Approval required · '||n.label,
 'warning',w.id,r.id,NULL,v.version_no,NULL
 FROM workflow_run_approvals a
 JOIN workflow_runs r ON r.id=a.run_id AND r.version_id=a.version_id
 JOIN workflow_nodes n ON n.version_id=a.version_id AND n.node_key=a.node_key
 JOIN workflow_versions v ON v.id=a.version_id JOIN workflows w ON w.id=v.workflow_id
 WHERE w.workspace_id=$1 AND w.is_playground AND w.archived_at IS NULL
 AND r.status='waiting' AND r.wait_node=a.node_key AND r.resume_at=a.expires_at
 AND a.decision IS NULL AND a.expires_at>statement_timestamp()
 UNION ALL
 SELECT concat_ws(':','binding',b."workflowId",b.version,b.node),w."updatedAt",b.workflow,
 b.label||' · Unavailable reference','error',w.id,NULL,b.node,b.version,b.latest
 FROM bindings b JOIN workflows w ON w.id=b."workflowId" WHERE b.broken
 UNION ALL
 SELECT concat_ws(':','rotate',id,revision),updated_at + interval '90 days',name,
 'Review credential rotation · 90 days old','warning',NULL,NULL,NULL,NULL,NULL
 FROM credentials WHERE workspace_id=$1 AND revoked_at IS NULL AND updated_at <= now()-interval '90 days'
)`;
@Injectable()
export class NotificationService {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}
  async feed(page: number, only: boolean): Promise<NoticeFeed> {
    const [result] = await this.db.query(
      `${events}, visible AS (
 SELECT e.*, r.event_id IS NOT NULL AS read FROM events e LEFT JOIN notification_receipts r
 ON r.workspace_id=$1 AND r.event_id=e.id WHERE r.dismissed IS NOT TRUE
 )
 SELECT count(*) FILTER (WHERE NOT read)::int AS unread,
 count(*) FILTER (WHERE NOT read AND severity<>'info')::int AS important,
 count(*) FILTER (WHERE NOT $2 OR NOT read)::int AS total,
 coalesce((SELECT json_agg(json_strip_nulls(row_to_json(p))) FROM (
 SELECT * FROM visible WHERE NOT $2 OR NOT read ORDER BY at DESC,id LIMIT 40 OFFSET $3
 ) p),'[]') AS items FROM visible`,
      [localPlayground.workspaceId, only, page * 40],
    );
    return result;
  }
  async change(action: NoticeAction, id?: string) {
    const statement =
      action === "unread"
        ? "DELETE FROM notification_receipts WHERE workspace_id=$1 AND event_id=$2 AND NOT dismissed"
        : `INSERT INTO notification_receipts(workspace_id,event_id,dismissed)
 SELECT $1,id,$3 FROM events WHERE $2::text IS NULL OR id=$2
 ON CONFLICT(workspace_id,event_id) DO UPDATE SET dismissed=true WHERE excluded.dismissed`;
    const params =
      action === "unread"
        ? [localPlayground.workspaceId, id]
        : [
            localPlayground.workspaceId,
            action === "all" ? null : id,
            action === "dismiss",
          ];
    const [result] = await this.db.query(
      `${events}, modified AS (${statement} RETURNING event_id) SELECT count(*)::int AS changed FROM modified`,
      params,
    );
    return result;
  }
}
