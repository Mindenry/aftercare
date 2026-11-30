import type { Response } from 'express';
import { CSRF_COOKIE, SESSION_COOKIE } from './session.service';

export interface SessionCookies {
  token: string;
  csrfToken: string;
  expiresAt: Date;
}

export function setSessionCookies(
  response: Response,
  cookies: SessionCookies,
  secure: boolean,
): void {
  response.cookie(SESSION_COOKIE, cookies.token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    expires: cookies.expiresAt,
  });

  response.cookie(CSRF_COOKIE, cookies.csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure,
    path: '/',
    expires: cookies.expiresAt,
  });
}

export function clearSessionCookies(response: Response, secure: boolean): void {
  response.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
  });
  response.clearCookie(CSRF_COOKIE, {
    httpOnly: false,
    sameSite: 'lax',
    secure,
    path: '/',
  });
}
