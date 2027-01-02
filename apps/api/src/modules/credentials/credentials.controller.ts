import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  ServiceUnavailableException,
} from "@nestjs/common";
import { executionConfig } from "@workflow/config";
import {
  type CredentialUse,
  GitHubDiscoveryQuery,
  isConnector,
  MongodbDiscoverySchema,
  MysqlDiscoverySchema,
  PostgresDiscoverySchema,
  RedisDiscoverySchema,
  SlackChannelQuery,
} from "@workflow/contracts";
import {
  CredentialConflict,
  CredentialVault,
  InvalidCredential,
  VaultDisabled,
} from "@workflow/credentials";
import { LOCAL_WORKSPACE_ID } from "@workflow/database";
import {
  checkGitHub,
  isGithubFailure,
  isSlackFailure,
  listGitHub,
  listSlackChannels,
  slackTransport,
  testSlackBot,
} from "@workflow/integrations";
import {
  createRedisLimiter,
  githubPolicy,
  quotaTransport,
  slackPolicy,
} from "@workflow/rate-limiter";
import { DataSource } from "typeorm";

function handleError(error: unknown): never {
  if (error instanceof InvalidCredential)
    throw new BadRequestException("Invalid credential details.");
  if (error instanceof CredentialConflict)
    throw new ConflictException(
      "Credential unavailable or changed. Refresh the list.",
    );
  if (error instanceof VaultDisabled) throw new ServiceUnavailableException();
  throw error;
}

@Controller("playground/credentials")
export class CredentialsController {
  private readonly limiter =
    executionConfig().mode === "queue" ? createRedisLimiter() : undefined;
  onModuleDestroy() {
    this.limiter?.close();
  }
  private github(account: string, operation: string) {
    return this.limiter
      ? quotaTransport(this.limiter, githubPolicy(account, operation))
      : undefined;
  }
  private slack(account: string, method: string) {
    return this.limiter
      ? quotaTransport(this.limiter, slackPolicy(account, method))
      : slackTransport(account);
  }
  constructor(
    @Inject(CredentialVault) private readonly vault: CredentialVault,
    @Inject(DataSource) private readonly db: DataSource,
  ) {}
  @Get("usage") @Header("Cache-Control", "no-store") usage(): Promise<
    CredentialUse[]
  > {
    return this.db.query(
      `SELECT c.id AS "credentialId",w.id AS "workflowId",w.name,v.version_no AS version,v.published,
 json_agg(json_build_object('key',n.node_key,'label',n.label,'kind',n.kind) ORDER BY n.node_key) AS nodes
 FROM workflows w JOIN workflow_versions v ON v.workflow_id=w.id
 JOIN workflow_nodes n ON n.version_id=v.id
 JOIN credentials c ON c.workspace_id=w.workspace_id AND c.id::text=n.config->>'credentialId'
 WHERE w.workspace_id=$1 AND w.archived_at IS NULL AND w.is_playground AND n.kind IN ('github','githubTrigger','redisTrigger','rabbitmqTrigger','kafkaTrigger','telegramTrigger','s3Trigger','mongodbTrigger','mysqlTrigger','postgresTrigger','postgres','rabbitmq','kafka','s3','discord','telegram','notion','redis','mongodb','mysql','driveTrigger','gmailTrigger','sheetsTrigger','googleDrive','googleSheets','gmailSend','slackSend','httpRequest','webhook','waitForWebhook')
 GROUP BY c.id,w.id,w.name,v.version_no,v.published ORDER BY w.name,w.id,version DESC`,
      [LOCAL_WORKSPACE_ID],
    );
  }
  @Get()
  @Header("Cache-Control", "no-store")
  list() {
    return this.vault.list();
  }
  @Post()
  create(@Body() body: unknown) {
    return this.vault.create(body).catch(handleError);
  }
  @Put(":id")
  replace(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.vault.replace(id, body).catch(handleError);
  }
  @Post(":id/mongodb/catalog")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async mongodbCatalog(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    try {
      return await this.vault.mongodbCatalog(
        id,
        MongodbDiscoverySchema.parse(body),
      );
    } catch {
      throw new BadRequestException("Unable to load MongoDB metadata.");
    }
  }
  @Post(":id/mysql/catalog")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async mysqlCatalog(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    try {
      return await this.vault.mysqlCatalog(
        id,
        MysqlDiscoverySchema.parse(body),
      );
    } catch {
      throw new BadRequestException("Unable to load MySQL metadata.");
    }
  }
  @Post(":id/postgres/catalog")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async postgresCatalog(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    try {
      return await this.vault.postgresCatalog(
        id,
        PostgresDiscoverySchema.parse(body),
      );
    } catch {
      throw new BadRequestException("Unable to load PostgreSQL metadata.");
    }
  }
  @Post(":id/connector/:kind/test")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async connectorTest(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("kind") kind: string,
  ) {
    try {
      if (isConnector(kind)) return await this.vault.testConnector(kind, id);
    } catch {}
    throw new BadRequestException(
      "Connection failed. Check the approved target and credential.",
    );
  }
  @Post(":id/redis/catalog")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async redisCatalog(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    try {
      return await this.vault.redisCatalog(
        id,
        RedisDiscoverySchema.parse(body),
      );
    } catch {
      throw new BadRequestException("Unable to load Redis key metadata.");
    }
  }
  @Post(":id/redis/test")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async redisTest(@Param("id", ParseUUIDPipe) id: string) {
    try {
      await this.vault.redisCatalog(id, {});
      return { connected: true };
    } catch {
      throw new BadRequestException(
        "Redis connection failed. Check target, TLS and credentials.",
      );
    }
  }
  @Post(":id/mongodb/test")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async mongodbTest(@Param("id", ParseUUIDPipe) id: string) {
    try {
      return await this.vault.testMongodb(id);
    } catch {
      throw new BadRequestException(
        "MongoDB connection failed. Check target, TLS and credentials.",
      );
    }
  }
  @Post(":id/mysql/test")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async mysqlTest(@Param("id", ParseUUIDPipe) id: string) {
    try {
      return await this.vault.testMysql(id);
    } catch {
      throw new BadRequestException(
        "MySQL connection failed. Check target, TLS and credentials.",
      );
    }
  }
  @Post(":id/postgres/test")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async postgresTest(@Param("id", ParseUUIDPipe) id: string) {
    try {
      return await this.vault.testPostgres(id);
    } catch {
      throw new BadRequestException(
        "PostgreSQL connection failed. Check target, TLS and credentials.",
      );
    }
  }
  @Post(":id/slack/channels")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async channels(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const query = SlackChannelQuery.safeParse(body);
    if (!query.success) throw new BadRequestException("Invalid channel query.");
    try {
      return await this.vault.withSlackBot(id, (token, account) =>
        listSlackChannels(
          token,
          query.data.privateOnly,
          query.data.cursor,
          this.slack(account, "conversations.list"),
        ),
      );
    } catch (error) {
      if (isSlackFailure(error)) throw new BadRequestException(error.message);
      throw new BadRequestException(
        "Could not list Slack channels. Check the bot permissions or enter a channel ID.",
      );
    }
  }
  @Post(":id/github/options")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async options(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const query = GitHubDiscoveryQuery.safeParse(body);
    if (!query.success)
      throw new BadRequestException("Invalid GitHub options.");
    try {
      return await this.vault.withGitHub(id, (token, account) =>
        listGitHub(
          {
            token,
            credentialId: id,
            transport: this.github(account, "options"),
          },
          query.data.repository,
          query.data.page,
        ),
      );
    } catch (error) {
      if (isGithubFailure(error)) throw new BadRequestException(error.message);
      throw new BadRequestException(
        "Could not list GitHub options. Check repository access or enter a value manually.",
      );
    }
  }
  @Post(":id/google/test")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async testGoogle(@Param("id", ParseUUIDPipe) id: string) {
    try {
      return await this.vault.testGoogle(id);
    } catch {
      throw new BadRequestException(
        "Could not verify Google access. Reconnect the account.",
      );
    }
  }

  @Post(":id/github/test")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async testGitHub(@Param("id", ParseUUIDPipe) id: string) {
    try {
      return await this.vault.withGitHub(id, (token, account) =>
        checkGitHub({
          token,
          credentialId: id,
          transport: this.github(account, "identity"),
        }),
      );
    } catch (error) {
      if (isGithubFailure(error)) throw new BadRequestException(error.message);
      throw new BadRequestException(
        "Could not verify GitHub access. Check the token and connection.",
      );
    }
  }
  @Post(":id/slack/test")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async testSlack(@Param("id", ParseUUIDPipe) id: string) {
    try {
      return await this.vault.withSlackBot(id, (token, account) =>
        testSlackBot(token, this.slack(account, "auth.test")),
      );
    } catch (error) {
      if (isSlackFailure(error)) throw new BadRequestException(error.message);
      throw new BadRequestException(
        "Could not verify this Slack bot. Check the token and connection.",
      );
    }
  }
  @Post(":id/revoke")
  @HttpCode(200)
  revoke(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.vault.revoke(id, body).catch(handleError);
  }
}
