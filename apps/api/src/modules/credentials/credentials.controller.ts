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
import {
  type CredentialUse,
  GitHubDiscoveryQuery,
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
 WHERE w.workspace_id=$1 AND w.archived_at IS NULL AND w.is_playground AND n.kind IN ('github','slackSend','httpRequest','webhook','waitForWebhook')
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
      return await this.vault.withSlackBot(id, (token) =>
        listSlackChannels(
          token,
          query.data.privateOnly,
          query.data.cursor,
          slackTransport(id),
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
      return await this.vault.withGitHub(id, (token) =>
        listGitHub(
          { token, credentialId: id },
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
  @Post(":id/github/test")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async testGitHub(@Param("id", ParseUUIDPipe) id: string) {
    try {
      return await this.vault.withGitHub(id, (token) =>
        checkGitHub({ token, credentialId: id }),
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
      return await this.vault.withSlackBot(id, (token) =>
        testSlackBot(token, slackTransport(id)),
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
