import type {
  ResourceKind,
  SearchMatch,
  SearchRequest,
} from "@workflow/contracts";
import { localPlayground } from "@workflow/database";
import type { DataSource } from "typeorm";

// The projection is an allowlist. Never index configs, sample data, errors, or secrets.
const sources: Record<ResourceKind, string> = {
  workflow: `SELECT w.id,w.name AS label,concat_ws(' · ','v'||v.version_no,nullif(w.organization->>'folder',''),nullif(array_to_string(ARRAY(SELECT jsonb_array_elements_text(w.organization->'tags')),', '),'')) AS hint,NULL::text AS owner,v.version_no AS version,w."updatedAt" AS at FROM current_version v JOIN workflows w ON w.id=v.workflow_id`,
  node: `SELECT n.node_key AS id,n.label,concat(w.name,' · ',n.kind) AS hint,w.id AS owner,v.version_no AS version,w."updatedAt" AS at FROM current_version v JOIN workflows w ON w.id=v.workflow_id JOIN workflow_nodes n ON n.version_id=v.id`,
  run: `SELECT r.id::text AS id,w.name AS label,r.status::text AS hint,w.id AS owner,v.version_no AS version,r.queued_at AS at FROM workflow_runs r JOIN workflow_versions v ON v.id=r.version_id JOIN workflows w ON w.id=v.workflow_id WHERE w.workspace_id=$1 AND w.is_playground AND w.archived_at IS NULL`,
  credential: `SELECT id::text,name AS label,concat(kind,' · ',CASE WHEN revoked_at IS NULL THEN 'active' ELSE 'revoked' END) AS hint,NULL::text AS owner,NULL::integer AS version,updated_at AS at FROM credentials WHERE workspace_id=$1`,
  template: `SELECT id::text,snapshot#>>'{draft,name}' AS label,category AS hint,NULL::text AS owner,NULL::integer AS version,created_at AS at FROM workflow_templates WHERE workspace_id=$1`,
};
export function workspaceSearch(
  db: DataSource,
  { scope, term }: SearchRequest,
): Promise<SearchMatch[]> {
  const queries = Object.entries(sources)
    .filter(([kind]) => scope === "all" || scope === kind)
    .map(
      ([
        kind,
        source,
      ]) => `(SELECT '${kind}' AS kind,id,label,hint,owner,version FROM (${source}) s
 WHERE label ILIKE $2 ESCAPE '!' OR hint ILIKE $2 ESCAPE '!' OR id ILIKE $2 ESCAPE '!' OR strpos(lower(concat_ws(' ',label,hint)),lower($3))>0
 ORDER BY (lower(label)=lower($3)) DESC,(strpos(lower(label),lower($3))=1) DESC,
 (strpos(lower(concat_ws(' ',label,hint,id)),lower($3))>0) DESC,at DESC,id LIMIT $4)`,
    );
  const pattern = [
    "%",
    ...Array.from(term, (c) => `${("!_%".includes(c) ? "!" : "") + c}%`),
  ].join("");
  return db.query(
    `WITH current_version AS (
 SELECT DISTINCT ON (w.id) v.id,v.workflow_id,v.version_no FROM workflows w JOIN workflow_versions v ON v.workflow_id=w.id
 WHERE w.workspace_id=$1 AND w.is_playground AND w.archived_at IS NULL ORDER BY w.id,v.version_no DESC)
 ${queries.join(" UNION ALL ")}`,
    [localPlayground.workspaceId, pattern, term, scope === "all" ? 6 : 25],
  );
}
