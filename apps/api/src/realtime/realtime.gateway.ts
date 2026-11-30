import { Injectable } from '@nestjs/common';
import {
  ConnectedSocket,
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { SessionService, SESSION_COOKIE } from '../auth/session.service';

@WebSocketGateway({
  namespace: '/ws',
  path: '/socket.io',
  // F-04: mirror the HTTP CORS_ORIGINS allowlist; never `origin: true`.
  cors: {
    origin(origin, callback) {
      const allowed = (process.env.CORS_ORIGINS ?? 'http://localhost:3000')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
      if (!origin || allowed.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin is not allowed'));
    },
    credentials: true,
  },
})
@Injectable()
export class RealtimeGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  constructor(private readonly sessions: SessionService) {}

  async handleConnection(@ConnectedSocket() socket: Socket): Promise<void> {
    try {
      const token = parseCookie(socket.handshake.headers.cookie, SESSION_COOKIE);
      if (!token) {
        socket.disconnect(true);
        return;
      }
      const authenticated = await this.sessions.authenticate(token);
      if (!authenticated) {
        socket.disconnect(true);
        return;
      }
      socket.data.organizationId = authenticated.user.organizationId;
      socket.data.userId = authenticated.user.id;
      await socket.join(`org:${authenticated.user.organizationId}`);
    } catch {
      socket.disconnect(true);
    }
  }

  /** Events are scoped to one organization room; nothing crosses tenants. */
  emitToOrganization(organizationId: string, event: string, payload: unknown): void {
    this.server?.to(`org:${organizationId}`).emit('aftercare:event', {
      type: event,
      at: new Date().toISOString(),
      data: payload,
    });
  }
}

function parseCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}
