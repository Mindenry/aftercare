import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { normalizePagination, pageOf } from '../common/pagination';
import type { AuthenticatedRequest } from '../common/express';
import type { SessionUser } from '@aftercare/shared';
import { AuthService } from './auth.service';
import { SessionService, CSRF_COOKIE } from './session.service';
import { clearSessionCookies, setSessionCookies } from './cookies';
import {
  AcceptInvitationDto,
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './dto/auth.dto';
import { randomBytes } from 'node:crypto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
  ) {}

  @Public()
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionUser> {
    const result = await this.auth.register(
      dto,
      request.ip,
      request.header('user-agent') ?? undefined,
    );
    setSessionCookies(response, result, this.auth.cookieSecurity);
    return result.user;
  }

  @Public()
  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionUser> {
    const result = await this.auth.login(dto, request.ip, request.header('user-agent') ?? undefined);
    setSessionCookies(response, result, this.auth.cookieSecurity);
    return result.user;
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(
      request.sessionId,
      request.user.id,
      request.user.organizationId,
    );
    clearSessionCookies(response, this.auth.cookieSecurity);
  }

  @Get('me')
  @ApiOkResponse({ description: 'Current session user' })
  async me(@CurrentUser() user: SessionUser): Promise<SessionUser> {
    return this.auth.me(user.id);
  }

  @Public()
  @Get('csrf')
  csrf(@Res({ passthrough: true }) response: Response): { csrfToken: string } {
    const token = this.sessions.issueCsrfToken();
    response.cookie(CSRF_COOKIE, token, {
      httpOnly: false,
      sameSite: 'lax',
      secure: this.auth.cookieSecurity,
      path: '/',
    });
    return { csrfToken: token };
  }

  @Public()
  @Post('forgot-password')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(202)
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<{ accepted: true }> {
    await this.auth.forgotPassword(dto);
    return { accepted: true };
  }

  @Public()
  @Post('reset-password')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(204)
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    await this.auth.resetPassword(dto);
  }

  @Post('change-password')
  @HttpCode(204)
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<void> {
    await this.auth.changePassword(
      request.user.id,
      request.sessionId,
      request.user.organizationId,
      dto,
    );
  }

  @Public()
  @Post('accept-invitation')
  @HttpCode(200)
  async acceptInvitation(
    @Body() dto: AcceptInvitationDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionUser> {
    const result = await this.auth.acceptInvitation(
      dto,
      request.ip,
      request.header('user-agent') ?? undefined,
    );
    setSessionCookies(response, result, this.auth.cookieSecurity);
    return result.user;
  }

  @Get('sessions')
  async listSessions(@Req() request: AuthenticatedRequest) {
    const rows = await this.sessions.listForUser(request.user.id, request.sessionId);
    return pageOf(rows, rows.length, normalizePagination({ pageSize: 100 }, 'createdAt'));
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  async revokeSession(
    @Param('id') id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<void> {
    await this.auth.revokeSession(user.id, id);
  }
}
