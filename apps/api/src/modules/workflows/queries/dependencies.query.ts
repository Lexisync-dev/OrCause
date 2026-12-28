export const dependenciesQuery = `
SELECT w.id AS "workflowId",w.name AS workflow,v.version_no AS version,
COALESCE(v.id IN (t.active_version_id,s.active_version_id,h.active_version_id),false) AS active,
v.version_no=(SELECT max(version_no) FROM workflow_versions WHERE workflow_id=w.id) AS latest,
n.node_key AS node,n.label,n.kind,c.id AS "credentialId",c.name AS credential,src.id AS "sourceId",src.name AS source,
CASE WHEN n.kind='errorTrigger' THEN src.id IS NULL
WHEN n.kind='webhook' OR (n.kind='httpRequest' AND COALESCE(n.config->>'credentialId','')<>'')
THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR ((n.kind='webhook')<>(c.kind='webhook')) ELSE false END AS broken
FROM workflows w
LEFT JOIN workflow_triggers t ON t.workflow_id=w.id
LEFT JOIN workflow_schedules s ON s.workflow_id=w.id
LEFT JOIN workflow_error_handlers h ON h.workflow_id=w.id
JOIN workflow_versions v ON v.workflow_id=w.id AND
(v.id IN (t.active_version_id,s.active_version_id,h.active_version_id) OR v.version_no=(SELECT max(version_no) FROM workflow_versions WHERE workflow_id=w.id))
JOIN workflow_nodes n ON n.version_id=v.id AND n.kind IN ('webhook','errorTrigger','manual','schedule','httpRequest')
LEFT JOIN credentials c ON n.kind IN ('webhook','httpRequest') AND c.workspace_id=w.workspace_id AND c.id::text=n.config->>'credentialId'
LEFT JOIN workflows src ON n.kind='errorTrigger' AND src.id::text=n.config->>'sourceWorkflowId' AND src.workspace_id=w.workspace_id AND src.archived_at IS NULL AND src.is_playground
WHERE w.workspace_id=$1 AND w.is_playground AND w.archived_at IS NULL
ORDER BY w.name,w.id,v.version_no DESC,n.node_key`;
