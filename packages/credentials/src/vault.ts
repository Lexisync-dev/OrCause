import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import {
  type ConnectorKind,
  CreateCredentialSchema,
  type CredentialList,
  type CredentialMetadata,
  FinishOAuthSchema,
  type GoogleAction,
  isConnector,
  type OAuthHealth,
  oauthCatalog,
  ReplaceCredentialSchema,
  RevokeCredentialSchema,
  StartOAuthSchema,
  supportsGoogleAction,
} from "@workflow/contracts";
import { CredentialEntity } from "@workflow/database";
import {
  discoverMongodb,
  discoverMysql,
  discoverPostgres,
  discoverRedis,
  kafkaSource,
  mongodbChanges,
  mongodbTarget,
  mysqlTarget,
  notionTargetConfigured,
  type PollSource,
  postgresTarget,
  rabbitmqSource,
  readMysqlRows,
  readPostgresRows,
  redisSource,
  redisTarget,
  type SourceQuery,
  s3Source,
  telegramSource,
  testConnection,
  validateConnection,
  withMongodb,
  withMysql,
  withPostgres,
} from "@workflow/database-adapters";
import {
  availableProviders,
  beginAuthorization,
  configuration,
  coversScopes,
  exchange,
  finishAuthorization,
  identifyAccount,
  type Provider,
  servicesFor,
} from "@workflow/oauth";
import { type DataSource, type EntityManager, IsNull } from "typeorm";
import { Authorizations } from "./authorizations";
import { Keyring } from "./keyring";
import { accessToken, executionSecret, sealGrant } from "./oauth-tokens";

export class InvalidCredential extends Error {}
export class CredentialConflict extends Error {}
export class VaultDisabled extends Error {}

// A reconnect must never remove permissions used by existing published nodes.
function preservesAccess(provider: Provider, granted: string[]) {
  return (
    provider.id !== "google" ||
    granted.every((scope) => provider.scopes.includes(scope))
  );
}

function metadata({
  oauth,
  id,
  name,
  kind,
  revision,
  createdAt,
  updatedAt,
  revokedAt,
}: CredentialEntity): CredentialMetadata {
  return {
    id,
    name,
    kind,
    revision,
    ...(oauth ? { oauth } : {}),
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    revokedAt: revokedAt?.toISOString() ?? null,
  };
}

function validateSecret(kind: CredentialMetadata["kind"], secret: string) {
  if (isConnector(kind)) {
    try {
      validateConnection(kind, secret);
      return;
    } catch {
      throw new InvalidCredential();
    }
  }
  if (
    kind === "redis" ||
    kind === "postgres" ||
    kind === "mysql" ||
    kind === "mongodb"
  ) {
    try {
      (kind === "redis"
        ? redisTarget
        : kind === "postgres"
          ? postgresTarget
          : kind === "mongodb"
            ? mongodbTarget
            : mysqlTarget)(secret);
    } catch {
      throw new InvalidCredential();
    }
  }
  if (
    (kind === "webhook" && secret.length < 32) ||
    (kind === "githubPat" &&
      !/^(github_pat_|ghp_)[A-Za-z0-9_]{16,}$/.test(secret)) ||
    (kind === "slackBot" && !/^xoxb-[\w-]+$/.test(secret))
  )
    throw new InvalidCredential();
}
export class CredentialVault {
  readonly #keys?: Keyring;
  constructor(
    private readonly db: DataSource,
    private readonly workspaceId: string,
    config = process.env.WORKFLOW_CREDENTIAL_KEYS,
  ) {
    if (config) this.#keys = new Keyring(config);
  }
  private keys() {
    if (!this.#keys) throw new VaultDisabled();
    return this.#keys;
  }
  withSlackBot<T>(
    id: string,
    operation: (token: string, account: string) => Promise<T>,
  ) {
    return this.withProvider("slackBot", id, operation);
  }
  withGitHub<T>(
    id: string,
    operation: (token: string, account: string) => Promise<T>,
  ) {
    return this.withProvider("githubPat", id, operation);
  }
  async pollMysql(
    id: string,
    source: PollSource,
    position: string[] | null,
    signal: AbortSignal,
  ) {
    return this.withProvider("mysql", id, (secret) =>
      readMysqlRows(secret, source, position, signal),
    );
  }
  async pollPostgres(
    id: string,
    source: PollSource,
    position: string[] | null,
    signal: AbortSignal,
  ) {
    return this.withProvider("postgres", id, (secret) =>
      readPostgresRows(secret, source, position, signal),
    );
  }
  async source(
    provider: "telegram" | "redis" | "s3" | "kafka" | "rabbitmq",
    id: string,
    query: SourceQuery,
  ) {
    const read = {
      redis: redisSource,
      telegram: telegramSource,
      s3: s3Source,
      kafka: kafkaSource,
      rabbitmq: rabbitmqSource,
    }[provider];
    return this.withProvider(provider, id, (secret) => read(secret, query));
  }
  async testConnector(kind: ConnectorKind, id: string) {
    return this.withProvider(kind, id, (secret) =>
      testConnection(kind, secret),
    );
  }
  async redisCatalog(
    id: string,
    query: import("@workflow/contracts").RedisDiscovery,
  ) {
    return this.withProvider("redis", id, (secret) =>
      discoverRedis(secret, query),
    );
  }
  async mongodbStream(
    id: string,
    source: Parameters<typeof mongodbChanges>[1],
    cursor: string | null,
    signal: AbortSignal,
  ) {
    return this.withProvider("mongodb", id, (secret) =>
      mongodbChanges(secret, source, cursor, signal),
    );
  }
  async mongodbCatalog(
    id: string,
    query: import("@workflow/contracts").MongodbDiscovery,
  ) {
    return this.withProvider("mongodb", id, (secret) =>
      discoverMongodb(secret, query),
    );
  }
  async mysqlCatalog(
    id: string,
    query: import("@workflow/contracts").MysqlDiscovery,
  ) {
    return this.withProvider("mysql", id, (secret) =>
      discoverMysql(secret, query),
    );
  }
  async postgresCatalog(
    id: string,
    query: import("@workflow/contracts").PostgresDiscovery,
  ) {
    return this.withProvider("postgres", id, (secret) =>
      discoverPostgres(secret, query),
    );
  }
  async testMongodb(id: string) {
    return this.withProvider("mongodb", id, (secret) =>
      withMongodb(secret, false, async (db, signal) => {
        await db.command({ ping: 1 }, { signal });
        return { connected: true };
      }),
    );
  }
  async testMysql(id: string) {
    return this.withProvider("mysql", id, (secret) =>
      withMysql(secret, "read", async (client) => {
        await client.query("SELECT 1");
        return { connected: true };
      }),
    );
  }
  async testPostgres(id: string) {
    return this.withProvider("postgres", id, (secret) =>
      withPostgres(secret, "read", async (client) => {
        await client.query("SELECT 1");
        return { connected: true };
      }),
    );
  }
  async pollGoogle<T>(
    id: string,
    action: GoogleAction,
    operation: (token: string, subject: string) => Promise<T>,
  ) {
    return this.withProvider("googleOAuth", id, operation, action);
  }
  async testGoogle(id: string) {
    return this.withProvider("googleOAuth", id, async (access, subject) => {
      const identity = await identifyAccount("google", { access });
      if (identity.subject !== subject || identity.account.includes(access))
        throw new InvalidCredential();
      return { connected: true };
    });
  }
  private async withProvider<T>(
    kind:
      | ConnectorKind
      | "redis"
      | "mongodb"
      | "mysql"
      | "postgres"
      | "slackBot"
      | "githubPat"
      | "googleOAuth",
    id: string,
    operation: (token: string, account: string) => Promise<T>,
    googleAction?: GoogleAction,
  ): Promise<T> {
    const row = await this.db
      .getRepository(CredentialEntity)
      .createQueryBuilder("c")
      .addSelect(["c.keyId", "c.ciphertext"])
      .where({
        id,
        workspaceId: this.workspaceId,
        kind,
        revokedAt: IsNull(),
      })
      .getOne();
    if (!row || (googleAction && !supportsGoogleAction(row, googleAction)))
      throw new InvalidCredential();
    const keys = this.keys();
    let token: string;
    try {
      token = await executionSecret(this.db, keys, row);
    } catch {
      throw new InvalidCredential();
    }
    return operation(token, row.oauth?.subject ?? id);
  }
  async verifyWebhook(manager: EntityManager, id: string, provided: string) {
    if (!this.#keys || provided.length < 32 || provided.length > 4096)
      return false;
    return this.checkWebhook(manager, id, (secret) => {
      const expected = Buffer.from(secret),
        actual = Buffer.from(provided);
      return (
        expected.length === actual.length && timingSafeEqual(expected, actual)
      );
    });
  }
  async verifySignedDelivery(
    manager: EntityManager,
    id: string,
    subscriptionId: string,
    timestamp: string,
    raw: Buffer,
    signature: string,
  ) {
    if (
      !/^[0-9a-f]{64}$/.test(signature) ||
      !/^\d{10}$/.test(timestamp) ||
      Math.abs(Date.now() - Number(timestamp) * 1000) > 300000
    )
      return false;
    return this.checkWebhook(manager, id, (secret) => {
      const digest = createHmac("sha256", secret)
        .update(`${subscriptionId}.${timestamp}.`)
        .update(raw)
        .digest();
      return (
        timingSafeEqual(digest, Buffer.from(signature, "hex")) &&
        !JSON.stringify(JSON.parse(raw.toString("utf8"))).includes(
          JSON.stringify(secret).slice(1, -1),
        )
      );
    });
  }
  private async checkWebhook(
    manager: EntityManager,
    id: string,
    check: (secret: string) => boolean,
  ) {
    if (!this.#keys) return false;
    const row = await manager
      .getRepository(CredentialEntity)
      .createQueryBuilder("c")
      .addSelect(["c.keyId", "c.ciphertext"])
      .where({
        id,
        workspaceId: this.workspaceId,
        kind: "webhook",
        revokedAt: IsNull(),
      })
      .setLock("pessimistic_read")
      .getOne();
    if (!row) return false;
    try {
      return check(this.#keys.open(row));
    } catch {
      return false;
    }
  }
  async checkOAuth(id: string, revision: number): Promise<OAuthHealth> {
    const repo = this.db.getRepository(CredentialEntity);
    const where = { workspaceId: this.workspaceId, id, revision };
    const row = await repo
      .createQueryBuilder("c")
      .addSelect(["c.keyId", "c.ciphertext"])
      .where(where)
      .getOne();
    if (!row?.oauth || oauthCatalog[row.oauth.provider]?.kind !== row.kind)
      throw new InvalidCredential();
    const result = (status: OAuthHealth["status"]) => ({
      status,
      checkedAt: new Date().toISOString(),
    });
    if (row.revokedAt) return result("revoked");
    if (!this.#keys) return result("unavailable");
    if (
      !row.oauth.refreshable &&
      row.oauth.expiresAt !== null &&
      row.oauth.expiresAt <= Date.now()
    )
      return result("reconnect");
    try {
      const access = await accessToken(this.db, this.#keys, row);
      const identity = await identifyAccount(row.oauth.provider, { access });
      if (!(await repo.existsBy({ ...where, revokedAt: IsNull() })))
        return result("unavailable");
      return result(
        identity.subject === row.oauth.subject ? "connected" : "reconnect",
      );
    } catch {
      return result("unavailable");
    }
  }
  providers() {
    return this.#keys
      ? availableProviders().filter(
          (p) =>
            p.id !== "notion" ||
            notionTargetConfigured(process.env.OAUTH_NOTION_TARGET ?? ""),
        )
      : [];
  }
  async startOAuth(body: unknown) {
    this.keys();
    const {
      provider: id,
      service,
      services,
      binding,
      origin,
      incremental,
      reconnect,
    } = StartOAuthSchema.parse(body);
    let provider = configuration(id, process.env, services ?? service);
    if (
      id === "notion" &&
      !notionTargetConfigured(process.env.OAUTH_NOTION_TARGET ?? "")
    )
      throw new InvalidCredential();
    if (origin !== provider.origin) throw new InvalidCredential();
    if (reconnect) {
      const row = await this.db.getRepository(CredentialEntity).findOneBy({
        id: reconnect.credentialId,
        workspaceId: this.workspaceId,
        revision: reconnect.revision,
        kind: provider.kind,
        revokedAt: IsNull(),
      });
      if (row?.oauth?.provider !== id) throw new CredentialConflict();
      if (incremental) {
        const union = new Set([
          ...servicesFor(row.oauth.scopes),
          ...(services ?? []),
        ]);
        provider = configuration(id, process.env, [...union]);
      }
      if (
        (id === "notion" &&
          !coversScopes(id, provider.scopes, row.oauth.scopes)) ||
        !preservesAccess(provider, row.oauth.scopes)
      )
        throw new CredentialConflict();
    }
    const { url, digest } = beginAuthorization(provider, binding);
    await new Authorizations(this.db, this.workspaceId).save(
      digest,
      id,
      reconnect ?? { credentialId: null, revision: null },
    );
    return {
      url,
      ...(incremental ? { services: servicesFor(provider.scopes) } : {}),
    };
  }
  async finishOAuth(body: unknown) {
    const keys = this.keys();
    const {
      provider: id,
      service,
      services,
      state,
      binding,
      code,
    } = FinishOAuthSchema.parse(body);
    const provider = configuration(id, process.env, services ?? service);
    const attempts = new Authorizations(this.db, this.workspaceId);
    const { pending, fields } = await finishAuthorization(
      provider,
      state,
      binding,
      code,
      (digest) => attempts.take(digest, id),
    );
    if (
      id === "notion" &&
      !notionTargetConfigured(process.env.OAUTH_NOTION_TARGET ?? "")
    )
      throw new InvalidCredential();
    const tokens = await exchange(provider, fields);
    if (id === "notion")
      validateSecret(
        "notion",
        process.env.OAUTH_NOTION_TARGET + ":" + tokens.access,
      );
    const { subject, account } = await identifyAccount(id, tokens);
    if (
      !subject ||
      !account ||
      account.length > 160 ||
      /[\p{Cc}\p{Cf}]/u.test(account) ||
      [tokens.access, tokens.refresh, provider.secret].some(
        (secret) =>
          secret &&
          JSON.stringify([account, subject, tokens.scopes]).includes(secret),
      )
    )
      throw new InvalidCredential();
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(CredentialEntity);
      const identity = { provider: id, account, subject };
      if (pending.credentialId) {
        const row = await repo.findOne({
          where: {
            id: pending.credentialId,
            workspaceId: this.workspaceId,
            kind: provider.kind,
            revokedAt: IsNull(),
          },
          lock: { mode: "pessimistic_write" },
        });
        if (
          !row ||
          row.revision !== pending.revision ||
          row.oauth?.provider !== id ||
          !coversScopes(id, tokens.scopes, row.oauth.scopes) ||
          row.oauth.subject !== subject
        )
          throw new CredentialConflict();
        await attempts.invalidate(manager, row.id);
        row.revision++;
        await repo.update(row.id, {
          ...sealGrant(keys, row, identity, tokens),
          revision: row.revision,
        });
        return { id: row.id };
      }
      const row = {
        id: randomUUID(),
        workspaceId: this.workspaceId,
        revision: 1,
        kind: provider.kind,
        name: `${provider.name} · ${account}`.slice(0, 80),
      };
      await repo.insert({ ...row, ...sealGrant(keys, row, identity, tokens) });
      return { id: row.id };
    });
  }
  async list(): Promise<CredentialList> {
    const rows = await this.db.getRepository(CredentialEntity).find({
      where: { workspaceId: this.workspaceId },
      order: { createdAt: "DESC", id: "ASC" },
    });
    return { enabled: Boolean(this.#keys), credentials: rows.map(metadata) };
  }
  async create(body: unknown) {
    const result = CreateCredentialSchema.safeParse(body);
    if (!result.success) throw new InvalidCredential();
    const { name, kind, secret } = result.data;
    validateSecret(kind, secret);
    const row = {
      id: randomUUID(),
      workspaceId: this.workspaceId,
      name,
      kind,
      revision: 1,
    };
    const repo = this.db.getRepository(CredentialEntity);
    await repo.insert({ ...row, ...this.keys().seal(row, secret) });
    return metadata(
      await repo.findOneByOrFail({ id: row.id, workspaceId: this.workspaceId }),
    );
  }
  async replace(id: string, body: unknown) {
    const result = ReplaceCredentialSchema.safeParse(body);
    if (!result.success) throw new InvalidCredential();
    return this.change(id, result.data.revision, result.data.secret);
  }
  async revoke(id: string, body: unknown) {
    const result = RevokeCredentialSchema.safeParse(body);
    if (!result.success) throw new InvalidCredential();
    return this.change(id, result.data.revision, null);
  }
  private change(id: string, revision: number, secret: string | null) {
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(CredentialEntity);
      const where = { id, workspaceId: this.workspaceId };
      const row = await repo.findOne({
        where: { ...where, revision, revokedAt: IsNull() },
        lock: { mode: "pessimistic_write" },
      });
      if (!row) throw new CredentialConflict();
      if (secret !== null && row.oauth) throw new InvalidCredential();
      if (secret !== null) validateSecret(row.kind, secret);
      row.revision++;
      if (row.oauth && secret === null)
        await new Authorizations(this.db, this.workspaceId).invalidate(
          manager,
          id,
        );
      const changes =
        secret === null
          ? { revokedAt: new Date(), keyId: null, ciphertext: null }
          : this.keys().seal(row, secret);
      await repo.update(where, { ...changes, revision: row.revision });
      return metadata(await repo.findOneByOrFail(where));
    });
  }

  // Re-encryption is atomic per workspace and does not change the user's secret revision.
  async rewrap() {
    const keys = this.keys();
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(CredentialEntity);
      const rows = await repo
        .createQueryBuilder("c")
        .addSelect(["c.keyId", "c.ciphertext"])
        .where({ workspaceId: this.workspaceId, revokedAt: IsNull() })
        .orderBy("c.id")
        .setLock("pessimistic_write")
        .getMany();
      let changed = 0;
      for (const row of rows) {
        const secret = keys.open(row);
        if (row.keyId === keys.active) continue;
        await repo.update(
          { id: row.id, workspaceId: this.workspaceId },
          keys.seal(row, secret),
        );
        changed++;
      }
      return changed;
    });
  }
}
