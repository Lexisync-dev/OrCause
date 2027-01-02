import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { CredentialRevisionSchema } from "@workflow/contracts";
import { CredentialVault } from "@workflow/credentials";

@Controller("playground/credentials/oauth")
export class OAuthController {
  constructor(
    @Inject(CredentialVault) private readonly vault: CredentialVault,
  ) {}
  @Get("providers")
  @Header("Cache-Control", "no-store")
  providers() {
    return this.vault.providers();
  }
  @Post(":id/health")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async health(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    try {
      const { revision } = CredentialRevisionSchema.parse(body);
      return await this.vault.checkOAuth(id, revision);
    } catch {
      throw new BadRequestException(
        "Connection changed or unavailable. Refresh credentials.",
      );
    }
  }
  @Post("start")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async start(@Body() body: unknown) {
    try {
      return await this.vault.startOAuth(body);
    } catch {
      throw new BadRequestException(
        "Could not start authorization. Check the provider settings.",
      );
    }
  }
  @Post("callback")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async callback(@Body() body: unknown) {
    try {
      return await this.vault.finishOAuth(body);
    } catch {
      throw new BadRequestException(
        "Authorization failed. Start again from Credentials.",
      );
    }
  }
}
