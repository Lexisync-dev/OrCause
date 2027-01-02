import "reflect-metadata";
import { expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import {
  TriggerSubscriptionEntity,
  WorkflowRunEntity,
} from "@workflow/database";
import { executeLeased, executors } from "@workflow/orchestrator";
import { IntegrationTriggers } from "@workflow/triggers";
import { DataSource } from "typeorm";
import { AppModule } from "../../apps/api/src/app.module";
import { configureHttp } from "../../apps/api/src/http.config";
import { schedulerTriggers } from "../../apps/api/src/modules/webhooks/integration-poll.provider";
import { useTestDatabase } from "./fixtures/database";

useTestDatabase();
const cases = [
  {
    provider: "sheets",
    service: "sheets",
    scope: "spreadsheets",
    event: "row.updated",
    config: {
      spreadsheetId: "demo-sheet-123",
      sheet: "Orders",
      range: "A2:D51",
    },
    origin: "https://sheets.googleapis.com",
    baseline: { range: "Orders!A2:D51", values: [[1]] },
    page: { range: "Orders!A2:D51", values: [[2], [3]] },
  },
  {
    provider: "gmail",
    service: "gmailMetadata",
    scope: "gmail.metadata",
    event: "message.received",
    config: {},
    origin: "https://gmail.googleapis.com",
    baseline: { historyId: "100" },
    page: {
      historyId: "101",
      history: [
        {
          messagesAdded: [
            { message: { id: "abc", threadId: "abc", labelIds: ["INBOX"] } },
          ],
        },
      ],
    },
  },
  {
    provider: "drive",
    service: "drive",
    scope: "drive.file",
    event: "file.created",
    config: {},
    origin: "https://www.googleapis.com",
    baseline: { startPageToken: "100" },
    page: {
      newStartPageToken: "101",
      changes: [
        {
          file: {
            id: "demo",
            version: "1",
            name: "report",
            createdTime: "2026-01-01",
            modifiedTime: "2026-01-01",
          },
        },
      ],
    },
  },
];
for (const fixture of cases)
  test(fixture.provider +
    " baseline, durable poll, execution and deactivation", async () => {
    const env = {
      WORKFLOW_ENV: "local",
      WORKFLOW_CREDENTIAL_KEYS: `test:${randomBytes(32).toString("hex")}`,
      EXECUTION_MODE: "in-process",
      OAUTH_WEB_ORIGIN: "https://work.example",
      OAUTH_GOOGLE_CLIENT_ID: "demo.apps.googleusercontent.com",
      OAUTH_GOOGLE_CLIENT_SECRET: "demo-private",
    };
    const previous = Object.keys(env).map((k) => [k, process.env[k]] as const);
    Object.assign(process.env, env);
    const original = globalThis.fetch;
    const app = await NestFactory.create<Parameters<typeof configureHttp>[0]>(
      AppModule,
      { bodyParser: false, logger: false, abortOnError: false },
    );
    try {
      configureHttp(app, { production: false });
      await app.listen(0, "127.0.0.1");
      const root = await app.getUrl();

      const scope = "https://www.googleapis.com/auth/" + fixture.scope;
      let calls = 0;
      globalThis.fetch = Object.assign(
        async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
          const url = new URL(String(input));
          if (url.origin === "https://oauth2.googleapis.com")
            return Response.json({
              token_type: "Bearer",
              access_token: "test-google-access",
              refresh_token: "test-google-refresh",
              expires_in: new URLSearchParams(String(init?.body)).has(
                "refresh_token",
              )
                ? 3600
                : 10,
              scope: "openid email " + scope,
            });
          if (url.origin === "https://openidconnect.googleapis.com")
            return Response.json({
              sub: "123456",
              email_verified: true,
              email: "demo@example.org",
            });
          if (
            url.origin !== fixture.origin ||
            init?.redirect !== "error" ||
            new Headers(init.headers).get("authorization") !==
              "Bearer test-google-access"
          )
            throw Error("Invalid poll");
          return Response.json(calls++ === 0 ? fixture.baseline : fixture.page);
        },
        original,
      );
      async function post(path: string, data: unknown, status = 200) {
        const res = await original(`${root}/playground/${path}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(data),
        });
        expect(res.status).toBe(status);
        return res.json();
      }
      async function connect(service?: string) {
        const args = { binding: "a".repeat(43), provider: "google", service };
        const { url } = await post("credentials/oauth/start", {
          ...args,
          origin: env.OAUTH_WEB_ORIGIN,
        });
        expect(new URL(url).searchParams.get("scope")?.includes(scope)).toBe(
          !!service,
        );
        const body = {
          ...args,
          state: new URL(url).searchParams.get("state"),
          code: service || "identity",
        };
        if (service)
          await post(
            "credentials/oauth/callback",
            { ...body, service: undefined },
            400,
          );
        return (await post("credentials/oauth/callback", body)).id;
      }

      const credentialId = await connect(fixture.service);
      const draft = await post(
        "workflows",
        {
          name: fixture.provider,
          nodes: [
            {
              id: "watch",
              label: "Watch",
              kind: fixture.provider + "Trigger",
              x: 0,
              y: 0,
              config: { credentialId, event: fixture.event, ...fixture.config },
            },
            {
              id: "end",
              label: "End",
              kind: "output",
              x: 300,
              y: 0,
              config: {},
            },
          ],
          edges: [{ source: "watch", sourcePort: "out", target: "end" }],
        },
        201,
      );
      const path = "workflows/" + draft.id;
      const pub = await post(
        path + "/publish",
        { revision: draft.revision },
        201,
      );
      const action = {
        action: "activate",
        revision: pub.revision,
        google: fixture.provider,
        activeVersionId: null,
      };
      await post(path + "/webhook", { ...action, slack: true }, 400);
      await post(path + "/webhook", action);
      const db = app.get(DataSource),
        runs = db.getRepository(WorkflowRunEntity),
        subs = db.getRepository(TriggerSubscriptionEntity);
      const service = new IntegrationTriggers(db, schedulerTriggers(db));
      const { versionId } = draft;
      await service.pollDue();
      expect(await runs.countBy({ versionId })).toBe(0);
      const sub = await subs.findOneByOrFail({ sourceId: credentialId });
      expect(sub.cursor).toBeTruthy();
      await subs.update(sub.id, { nextAt: new Date(0) });
      await Promise.all([service.pollDue(), service.pollDue()]);
      expect(await runs.countBy({ versionId })).toBe(1);
      const run = await runs.findOneByOrFail({ versionId });
      expect(
        (await executeLeased(runs, run.id, executors)).output?.end.out,
      ).toMatchObject({
        body: { provider: fixture.provider, type: fixture.event },
      });
      await post(path + "/webhook", {
        action: "deactivate",
        revision: pub.revision,
        activeVersionId: versionId,
      });
      expect(await subs.countBy({ id: sub.id })).toBe(0);
    } finally {
      globalThis.fetch = original;
      await app.close();
      for (const [k, v] of previous)
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
    }
  }, 20000);
