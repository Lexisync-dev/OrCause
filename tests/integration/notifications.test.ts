import "reflect-metadata";
import { expect, test } from "bun:test";
import { databaseOptions, LOCAL_WORKSPACE_ID } from "@workflow/database";
import { DataSource } from "typeorm";
import { NotificationService } from "../../apps/api/src/modules/workflows/notifications.service";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("notification receipts span connections and never expose payloads or other workspaces", async () => {
  const db = await new DataSource(databaseOptions()).initialize();
  try {
    const service = new NotificationService(db);
    const [other] = await db.query(
      "INSERT INTO workspaces(name) VALUES('other') RETURNING id",
    );
    for (const workspace of [LOCAL_WORKSPACE_ID, other.id]) {
      const [w] = await db.query(
        `INSERT INTO workflows(id,name,description,workspace_id,is_playground,"createdAt","updatedAt") VALUES(gen_random_uuid(),'Demo','',$1,true,now(),now()) RETURNING id`,
        [workspace],
      );
      const [v] = await db.query(
        "INSERT INTO workflow_versions(id,workflow_id,version_no) VALUES(gen_random_uuid(),$1,1) RETURNING id",
        [w.id],
      );
      await db.query(
        "INSERT INTO workflow_nodes(version_id,node_key,kind,label,config) VALUES($1,'api','httpRequest','Fetch',$2)",
        [v.id, { credentialId: crypto.randomUUID() }],
      );
      await db.query(
        "UPDATE workflow_versions SET published_at=now() WHERE id=$1",
        [v.id],
      );
      await db.query(
        "INSERT INTO workflow_runs(id,version_id,status,started_at,finished_at,error_message) VALUES(gen_random_uuid(),$1,'failed',now(),now(),'sensitive')",
        [v.id],
      );
    }
    const feed = await service.feed(0, false);
    expect(feed).toMatchObject({ unread: 2, important: 2, total: 2 });
    expect(JSON.stringify(feed)).not.toContain("sensitive");
    const id = feed.items[0].id;
    expect(await service.change("read", "unknown")).toEqual({ changed: 0 });
    await service.change("read", id);
    expect((await new NotificationService(db).feed(0, true)).total).toBe(1);
    await service.change("unread", id);
    expect((await service.feed(0, true)).total).toBe(2);
    await service.change("dismiss", id);
    await db.query(
      `INSERT INTO workflow_runs(version_id,status,started_at,finished_at)
 SELECT v.id,'succeeded',now(),now() FROM workflow_versions v JOIN workflows w ON w.id=v.workflow_id CROSS JOIN generate_series(1,43)
 WHERE w.workspace_id=$1`,
      [LOCAL_WORKSPACE_ID],
    );
    const first = await service.feed(0, true);
    const second = await service.feed(1, true);
    expect(first.items.length).toBe(40);
    expect(second.items.length).toBe(4);
    expect(
      new Set([...first.items, ...second.items].map((row) => row.id)).size,
    ).toBe(44);
    expect(first.important).toBe(1);
    await service.change("all");
    expect(await service.feed(0, false)).toMatchObject({
      total: 44,
      unread: 0,
    });
    expect((await service.feed(1, true)).items).toEqual([]);
  } finally {
    await db.destroy();
  }
});
