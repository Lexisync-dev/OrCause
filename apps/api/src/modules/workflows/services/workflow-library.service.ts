import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from "@nestjs/common";
import {
  type ArchivedWorkflow,
  libraryChange,
  searchRequest,
} from "@workflow/contracts";
import { localPlayground, WorkflowEntity } from "@workflow/database";
import { DataSource, In, IsNull, Not } from "typeorm";
import { workspaceSearch } from "../queries/search.query";
@Injectable()
export class WorkflowLibraryService {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}
  search(body: unknown) {
    const parsed = searchRequest.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException("Invalid search request.");
    return workspaceSearch(this.db, parsed.data);
  }
  archived(): Promise<ArchivedWorkflow[]> {
    return this.db.query(
      'SELECT id,name,revision,archived_at AS "archivedAt" FROM workflows WHERE workspace_id=$1 AND is_playground AND archived_at IS NOT NULL ORDER BY archived_at DESC,id',
      [localPlayground.workspaceId],
    );
  }
  async change(body: unknown) {
    const result = libraryChange.safeParse(body);
    if (!result.success)
      throw new BadRequestException(
        "Choose up to 500 workflows and check folder names and tags.",
      );
    const { action, entries } = result.data;
    const ids = entries.map((e) => e.id);
    return this.db.transaction(async (manager) => {
      const rows = await manager.find(WorkflowEntity, {
        where: {
          ...localPlayground,
          id: In(ids),
          archivedAt: action === "restore" ? Not(IsNull()) : IsNull(),
        },
        order: { id: "ASC" },
        lock: { mode: "pessimistic_write" },
      });
      const byId = new Map(rows.map((r) => [r.id, r]));
      if (
        rows.length !== ids.length ||
        entries.some((e) => byId.get(e.id)?.revision !== e.revision)
      )
        throw new ConflictException("Library changed. Refresh and try again.");
      if (action === "archive") {
        const blocked = await manager.query(
          `
 SELECT 1 FROM workflow_runs r JOIN workflow_versions v ON r.version_id=v.id WHERE v.workflow_id=ANY($1) AND r.finished_at IS NULL
 UNION ALL SELECT 1 FROM workflow_triggers WHERE workflow_id=ANY($1) AND (active_version_id IS NOT NULL OR expires_at>now())
 UNION ALL SELECT 1 FROM workflow_schedules WHERE workflow_id=ANY($1) AND active_version_id IS NOT NULL
 UNION ALL SELECT 1 FROM workflow_error_handlers WHERE workflow_id=ANY($1) OR source_workflow_id=ANY($1) LIMIT 1`,
          [ids],
        );
        if (blocked.length)
          throw new ConflictException(
            "Finish or cancel open runs and deactivate triggers, listeners and linked error handlers before archiving.",
          );
      }
      if (action === "organize") {
        for (const { id, organization } of entries) {
          if (
            (byId.get(id)?.organization?.revision ?? 0) !==
            organization.revision
          )
            throw new ConflictException(
              "Organization changed. Refresh and try again.",
            );
          await manager.update(
            WorkflowEntity,
            { id },
            {
              organization: {
                ...organization,
                tags: [...new Set(organization.tags)],
                revision: organization.revision + 1,
              },
            },
          );
        }
      } else {
        await manager.update(
          WorkflowEntity,
          { id: In(ids) },
          {
            archivedAt: action === "archive" ? new Date() : null,
            revision: () => "revision+1",
            updatedAt: new Date(),
          },
        );
      }
      return { changed: ids.length };
    });
  }
}
