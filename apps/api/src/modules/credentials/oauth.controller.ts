import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Post,
} from "@nestjs/common";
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
