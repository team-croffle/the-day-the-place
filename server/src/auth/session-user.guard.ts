import type { IncomingHttpHeaders } from 'node:http';

import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { fromNodeHeaders } from 'better-auth/node';

import { AuthService } from './auth.service';

export interface SessionRequest {
  headers: IncomingHttpHeaders;
  sessionUserId?: string;
}

async function readSessionUserId(
  authService: AuthService,
  request: SessionRequest,
): Promise<string | undefined> {
  const session = await authService.auth.api.getSession({
    headers: fromNodeHeaders(request.headers),
  });
  return session?.user.id;
}

@Injectable()
export class SessionUserGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<SessionRequest>();
    const userId = await readSessionUserId(this.authService, request);
    if (!userId) throw new UnauthorizedException();
    request.sessionUserId = userId;
    return true;
  }
}

/** 세션이 있으면 회원 번호를 붙인다. 없어도 막지 않는다. */
@Injectable()
export class OptionalSessionGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<SessionRequest>();
    try {
      request.sessionUserId = await readSessionUserId(this.authService, request);
    } catch {
      request.sessionUserId = undefined;
    }
    return true;
  }
}
