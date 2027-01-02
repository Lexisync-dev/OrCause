export const dependenciesQuery = `
SELECT w.id AS "workflowId",w.name AS workflow,v.version_no AS version,
COALESCE(v.id IN (t.active_version_id,s.active_version_id,h.active_version_id),false) AS active,
v.version_no=(SELECT max(version_no) FROM workflow_versions WHERE workflow_id=w.id) AS latest,
n.node_key AS node,n.label,n.kind,c.id AS "credentialId",c.name AS credential,src.id AS "sourceId",src.name AS source,
CASE WHEN n.kind IN ('errorTrigger','subWorkflow') THEN src.id IS NULL OR src.id=w.id
WHEN n.kind IN ('github','githubTrigger') THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'githubPat'
WHEN n.kind='rabbitmq' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'rabbitmq'
WHEN n.kind='kafka' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'kafka'
WHEN n.kind='s3' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'s3'
WHEN n.kind='discord' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'discord'
WHEN n.kind='notion' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'notion'
WHEN n.kind='telegram' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'telegram'
WHEN n.kind='redis' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'redis'
WHEN n.kind='redisTrigger' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'redis'
WHEN n.kind='rabbitmqTrigger' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'rabbitmq'
WHEN n.kind='kafkaTrigger' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'kafka'
WHEN n.kind='telegramTrigger' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'telegram'
WHEN n.kind='s3Trigger' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'s3'
WHEN n.kind IN ('mongodb','mongodbTrigger') THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'mongodb'
WHEN n.kind IN ('mysql','mysqlTrigger') THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'mysql'
WHEN n.kind IN ('postgres','postgresTrigger') THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'postgres'
WHEN n.kind='driveTrigger' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'googleOAuth' OR NOT COALESCE((c.oauth->'scopes') ? 'https://www.googleapis.com/auth/drive.file',false)
WHEN n.kind='gmailTrigger' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'googleOAuth' OR NOT COALESCE((c.oauth->'scopes') ? 'https://www.googleapis.com/auth/gmail.metadata',false)
WHEN n.kind='sheetsTrigger' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'googleOAuth' OR NOT COALESCE((c.oauth->'scopes') ? 'https://www.googleapis.com/auth/spreadsheets',false)
WHEN n.kind='googleDrive' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'googleOAuth' OR NOT COALESCE((c.oauth->'scopes') ? 'https://www.googleapis.com/auth/drive.file',false)
WHEN n.kind='googleSheets' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'googleOAuth' OR NOT COALESCE((c.oauth->'scopes') ? 'https://www.googleapis.com/auth/spreadsheets',false)
WHEN n.kind='gmailSend' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'googleOAuth' OR NOT COALESCE((c.oauth->'scopes') ? 'https://www.googleapis.com/auth/gmail.send',false)
WHEN n.kind='slackSend' THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR c.kind<>'slackBot'
WHEN n.kind='httpRequest' AND c.kind IN ('githubPat','slackBot','microsoftOAuth','googleOAuth','rabbitmq','kafka','s3','discord','telegram','notion','redis','mongodb','mysql','postgres') THEN true
WHEN n.kind IN ('webhook','waitForWebhook') OR (n.kind='httpRequest' AND COALESCE(n.config->>'credentialId','')<>'')
THEN c.id IS NULL OR c.revoked_at IS NOT NULL OR ((n.kind IN ('webhook','waitForWebhook'))<>(c.kind='webhook')) ELSE false END AS broken
FROM workflows w
LEFT JOIN workflow_triggers t ON t.workflow_id=w.id
LEFT JOIN workflow_schedules s ON s.workflow_id=w.id
LEFT JOIN workflow_error_handlers h ON h.workflow_id=w.id
JOIN workflow_versions v ON v.workflow_id=w.id AND
(v.id IN (t.active_version_id,s.active_version_id,h.active_version_id) OR v.version_no=(SELECT max(version_no) FROM workflow_versions WHERE workflow_id=w.id))
JOIN workflow_nodes n ON n.version_id=v.id AND n.kind IN ('webhook','waitForWebhook','errorTrigger','manual','notionTrigger','slackTrigger','schedule','httpRequest','github','githubTrigger','redisTrigger','rabbitmqTrigger','kafkaTrigger','telegramTrigger','s3Trigger','mongodbTrigger','mysqlTrigger','postgresTrigger','postgres','rabbitmq','kafka','s3','discord','telegram','notion','redis','mongodb','mysql','driveTrigger','gmailTrigger','sheetsTrigger','googleDrive','googleSheets','gmailSend','slackSend','subWorkflow')
LEFT JOIN credentials c ON n.kind IN ('webhook','waitForWebhook','httpRequest','github','githubTrigger','redisTrigger','rabbitmqTrigger','kafkaTrigger','telegramTrigger','s3Trigger','mongodbTrigger','mysqlTrigger','postgresTrigger','postgres','rabbitmq','kafka','s3','discord','telegram','notion','redis','mongodb','mysql','driveTrigger','gmailTrigger','sheetsTrigger','googleDrive','googleSheets','gmailSend','slackSend') AND c.workspace_id=w.workspace_id AND c.id::text=n.config->>'credentialId'
LEFT JOIN workflow_versions child ON n.kind='subWorkflow' AND child.id::text=n.config->>'versionId'
 AND child.published AND EXISTS (SELECT 1 FROM workflow_nodes m WHERE m.version_id=child.id AND m.kind='manual')
LEFT JOIN workflows src ON src.id=CASE WHEN n.kind='errorTrigger' THEN n.config->>'sourceWorkflowId' ELSE child.workflow_id END
 AND src.workspace_id=w.workspace_id AND src.archived_at IS NULL AND src.is_playground
WHERE w.workspace_id=$1 AND w.is_playground AND w.archived_at IS NULL
ORDER BY w.name,w.id,v.version_no DESC,n.node_key`;
