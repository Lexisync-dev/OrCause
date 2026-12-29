import { timingSafeEqual } from "node:crypto";
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from "@nestjs/common";
import type { accessConfig } from "@workflow/config";

function matches(value: string, token?: string) {
  if (!token) return false;
  const actual = Buffer.from(value),
    expected = Buffer.from(token);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export const WEBHOOK_INGRESS = Symbol("webhook-ingress");
export const APPROVAL_ACTION = Symbol("approval-action");
export const APPROVER = Symbol("approved-identity");
export interface ApprovalRequest {
  [APPROVER]?: string;
}

export class AccessGuard implements CanActivate {
  constructor(
    private readonly access: ReturnType<typeof accessConfig>,
    private readonly canReview?: (userId: string) => Promise<boolean>,
  ) {}
  async canActivate(context: ExecutionContext) {
    if (Reflect.getMetadata(WEBHOOK_INGRESS, context.getHandler()) === true)
      return true;
    const request = context.switchToHttp().getRequest();
    if (!this.access.production) {
      request[APPROVER] = "local";
      return true;
    }
    if (request.path === "/health" && request.method === "GET") return true;
    const match = /^Bearer ([!-~]+)$/i.exec(
      request.headers.authorization ?? "",
    );
    if (!match) throw new UnauthorizedException();
    if (matches(match[1], this.access.write)) return true;
    const member = this.access.approvers?.find((a) =>
      matches(match[1], a.token),
    );
    if (member) {
      if (
        !["GET", "HEAD"].includes(request.method) &&
        Reflect.getMetadata(APPROVAL_ACTION, context.getHandler()) !== true
      )
        throw new ForbiddenException();
      if (!(await this.canReview?.(member.userId)))
        throw new ForbiddenException();
      request[APPROVER] = member.userId;
      return true;
    }
    if (!matches(match[1], this.access.read)) throw new UnauthorizedException();
    if (!["GET", "HEAD"].includes(request.method))
      throw new ForbiddenException();
    return true;
  }
}
