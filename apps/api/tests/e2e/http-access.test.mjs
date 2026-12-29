import "reflect-metadata";
import { expect, test } from "bun:test";
import { NestFactory } from "@nestjs/core";
import { accessConfig, executionConfig } from "@workflow/config";
import { configureHttp } from "../../src/http.config";
import { NodesModule } from "../../src/modules/nodes/nodes.module";

test("production rejects missing, short or shared tokens", () => {
  for (const token of [undefined, "bad", "a".repeat(32)])
    expect(() =>
      accessConfig({
        WORKFLOW_ENV: "production",
        WORKFLOW_TOKEN: token,
        WORKFLOW_READ_TOKEN: token,
      }),
    ).toThrow();
});
test("review tokens must be named and distinct from each other and platform access", () => {
  const write = "a".repeat(32),
    read = "b".repeat(32),
    token = "c".repeat(32);
  const userId = crypto.randomUUID();
  const config = (entries) =>
    accessConfig({
      WORKFLOW_ENV: "production",
      WORKFLOW_TOKEN: write,
      WORKFLOW_READ_TOKEN: read,
      WORKFLOW_APPROVERS: JSON.stringify(entries),
    });
  for (const entries of [
    {},
    [{ userId: "local", token }],
    [{ userId, token: "bad" }],
    [{ userId, token: write }],
    [{ userId, token: read }],
    [
      { userId, token },
      { userId: crypto.randomUUID(), token },
    ],
    [
      { userId, token },
      { userId, token: "d".repeat(32) },
    ],
  ])
    expect(() => config(entries)).toThrow("WORKFLOW_APPROVERS");
  expect(config([{ userId, token }]).approvers[0].userId).toBe(userId);
});

test("production protects metadata, keeps documentation private and limits request size", async () => {
  const app = await NestFactory.create(NodesModule, {
    bodyParser: false,
    logger: false,
    abortOnError: false,
  });
  try {
    const token = "a".repeat(32);
    configureHttp(
      app,
      accessConfig({ WORKFLOW_ENV: "production", WORKFLOW_TOKEN: token }),
    );
    await app.listen(0, "127.0.0.1");
    const url = await app.getUrl();
    const path = `${url}/api/v1/nodes`;
    const headers = { Authorization: `Bearer ${token}` };
    expect((await fetch(path)).status).toBe(401);
    expect((await fetch(path, { headers })).status).toBe(200);
    expect((await fetch(`${url}/docs/openapi.json`, { headers })).status).toBe(
      404,
    );
    expect(
      (
        await fetch(path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ value: "z".repeat(270000) }),
        })
      ).status,
    ).toBe(413);
  } finally {
    await app.close();
  }
});
test("execution settings reject unknown modes and unsafe timeouts", () => {
  expect(executionConfig({}).mode).toBe("queue");
  expect(() => executionConfig({ EXECUTION_MODE: "inline" })).toThrow();
  for (const raw of ["0", "-1", "1.5", "86400001"])
    expect(() => executionConfig({ RUN_TIMEOUT_MS: raw })).toThrow();
});
