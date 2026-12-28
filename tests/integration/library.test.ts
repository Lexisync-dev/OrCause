import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";

import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
test("workspace bulk changes roll back on conflicts and archive preserves versions", async () => {
  const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
    AppModule,
    {
      bodyParser: false,
      logger: false,
      abortOnError: false,
    },
  );
  try {
    const write = crypto.randomUUID(),
      read = crypto.randomUUID();
    configureHttp(app, { production: true, read, write });
    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();
    const request = (path: string, method = "GET", body?: unknown) =>
      fetch(`${url}/playground/${path}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${write}`,
        },
        body: JSON.stringify(body),
      });
    const draft = {
      name: "Orders",
      nodes: [
        {
          id: "start",
          kind: "manual",
          config: { json: '{"a":1}' },
          label: "Start here",
          x: 11,
          y: -5,
        },
        {
          id: "end",
          kind: "output",
          config: {},
          label: "Result",
          x: 400,
          y: 20,
        },
      ],
      edges: [{ source: "start", sourcePort: "out", target: "end" }],
    };

    const create = async () => {
      const { id, revision, versionId } = await (
        await request("workflows", "POST", draft)
      ).json();
      return { id, revision, versionId };
    };
    const one = await create(),
      two = await create();
    const entries = [one, two].map(({ id, revision }) => ({ id, revision }));
    const update = (action: string, entries: unknown) =>
      request("workflows/library", "POST", { action, entries });
    const search = async (scope: string, term: string) =>
      (
        await fetch(
          `${url}/playground/search?${new URLSearchParams({ scope, term })}`,
          { headers: { Authorization: `Bearer ${read}` } },
        )
      ).json();
    expect(
      (
        await fetch(`${url}/playground/workflows/library`, {
          method: "POST",
          headers: { Authorization: `Bearer ${read}` },
        })
      ).status,
    ).toBe(403);
    const found = await search("node", "strt");
    expect(found).toHaveLength(2);
    expect(found[0]).toMatchObject({
      kind: "node",
      id: "start",
      label: "Start here",
    });
    expect(found[0]).not.toHaveProperty("config");
    expect(await search("all", "%")).toEqual([]);
    expect((await search("all", "")).length).toBe(6);
    expect((await request("search?scope=invalid&term=")).status).toBe(400);
    const org = entries.map((e) => ({
      ...e,
      organization: {
        revision: 0,
        tags: ["Ops"],
        folder: "Team/A",
        favorite: false,
      },
    }));
    expect(
      (
        await update("organize", [
          org[0],
          { ...org[1], organization: { ...org[1].organization, revision: 7 } },
        ])
      ).status,
    ).toBe(409);
    expect((await update("organize", org)).status).toBe(201);
    expect((await update("archive", [entries[0], entries[0]])).status).toBe(
      409,
    );
    expect((await update("archive", entries)).status).toBe(201);
    expect((await request(`workflows/${one.id}`)).status).toBe(404);
    const rows = await (await request("workflows/archived")).json();
    expect(rows.length).toBe(2);
    expect(await search("all", "")).toEqual([]);
    expect((await update("restore", entries)).status).toBe(409);
    expect(
      (
        await update(
          "restore",
          rows.map(({ id, revision }: { id: string; revision: number }) => ({
            id,
            revision,
          })),
        )
      ).status,
    ).toBe(201);
    expect(await (await request(`workflows/${one.id}`)).json()).toMatchObject({
      versionId: one.versionId,
      revision: 3,
    });
    const db = app.get(DataSource);
    await db.query(
      "UPDATE workflow_versions SET published_at=now() WHERE id=$1",
      [two.versionId],
    );
    await db.query("INSERT INTO workflow_runs(version_id) VALUES($1)", [
      two.versionId,
    ]);
    expect(
      (
        await update(
          "archive",
          entries.map((e) => ({ ...e, revision: 3 })),
        )
      ).status,
    ).toBe(409);
    expect(await (await request("workflows/archived")).json()).toEqual([]);
  } finally {
    await app.close();
  }
});
