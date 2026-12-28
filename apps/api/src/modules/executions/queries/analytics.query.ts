import { BadRequestException } from "@nestjs/common";
import type { RunAnalytics } from "@workflow/contracts";
import { localPlayground } from "@workflow/database";
import type { DataSource } from "typeorm";
export async function analytics(
  db: DataSource,
  from: string,
  until: string,
): Promise<RunAnalytics> {
  const start = Date.parse(from),
    end = Date.parse(until);
  if (!(start < end && end - start <= 93 * 86400000))
    throw new BadRequestException("Choose a range of 1 to 93 days.");
  const [row] = await db.query<RunAnalytics[]>(
    `
 WITH scoped AS (
 SELECT r.id,w.id AS workflow,w.name,r.queued_at,r.finished_at,r.status
 FROM workflow_runs r JOIN workflow_versions v ON v.id=r.version_id JOIN workflows w ON w.id=v.workflow_id
 WHERE w.is_playground AND w.archived_at IS NULL AND w.workspace_id=$1 AND r.queued_at >= $2 AND r.queued_at < $3
 ), days AS (
 SELECT to_char(queued_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS day,count(*) total,
 count(*) FILTER(WHERE status='succeeded') succeeded,count(*) FILTER(WHERE status='failed') failed,
 count(*) FILTER(WHERE status='cancelled') cancelled, round(avg(extract(epoch FROM finished_at-queued_at)*1000)) duration
 FROM scoped GROUP BY 1
 ), popular AS (
 SELECT workflow id,name,count(*) total,count(*) FILTER(WHERE status='failed') failed FROM scoped GROUP BY workflow,name ORDER BY total DESC,workflow LIMIT 10
 ), samples AS (
 SELECT s.id,s.workflow,s.name,s.queued_at,to_char(s.queued_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS day,
 n.kind,n.node_key,n.label,a.status,a.attempt,extract(epoch FROM a.finished_at-a.started_at)*1000 AS ms
 FROM scoped s JOIN node_attempts a ON a.run_id=s.id
 JOIN workflow_nodes n ON n.version_id=a.version_id AND n.node_key=a.node_key WHERE a.finished_at IS NOT NULL
 ), daily AS (
 SELECT kind,day, count(*) attempts,count(*) FILTER(WHERE status='failed') failed,
 count(*) FILTER(WHERE attempt>1) retries,round(avg(ms)) duration FROM samples GROUP BY kind,day
 ), timings AS (
 SELECT kind,round(avg(ms)) duration,count(*) attempts,count(DISTINCT id) runs,
 count(*) FILTER(WHERE status='failed') failed,count(*) FILTER(WHERE attempt>1) retries,
 round(percentile_cont(0.50) WITHIN GROUP (ORDER BY ms)) p50,
 round(percentile_cont(0.95) WITHIN GROUP (ORDER BY ms)) p95,
 round(percentile_cont(0.99) WITHIN GROUP (ORDER BY ms)) p99,
 (SELECT json_agg(d ORDER BY day) FROM daily d WHERE d.kind=samples.kind) daily
 FROM samples GROUP BY kind
 ), ranked AS (
 SELECT workflow "workflowId",name workflow,node_key "nodeKey",kind,(array_agg(label ORDER BY queued_at DESC,id DESC))[1] label,
 count(*) attempts,count(*) FILTER(WHERE status='failed') failed,count(DISTINCT id) runs,
 round(avg(ms)) duration,round(percentile_cont(0.95) WITHIN GROUP (ORDER BY ms)) p95
 FROM samples GROUP BY samples.workflow,name,node_key,kind
 ), slowest AS (
 SELECT * FROM ranked ORDER BY p95 DESC,attempts DESC,"workflowId","nodeKey",kind LIMIT 10
 ), failures AS (
 SELECT * FROM ranked WHERE failed>0 ORDER BY failed DESC,attempts DESC,"workflowId","nodeKey",kind LIMIT 10
 )
 SELECT coalesce((SELECT json_agg(slowest) FROM slowest),'[]') slowest,
 coalesce((SELECT json_agg(failures) FROM failures),'[]') failures,
 coalesce((SELECT json_agg(days ORDER BY day) FROM days),'[]') days,
 coalesce((SELECT json_agg(popular ORDER BY total DESC,id) FROM popular),'[]') workflows,
 coalesce((SELECT json_agg(timings ORDER BY duration DESC,kind) FROM timings),'[]') nodes
 `,
    [localPlayground.workspaceId, new Date(start), new Date(end)],
  );
  return row;
}
