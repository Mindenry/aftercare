import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { closeApp, createApp, request, type TestApp } from './helpers';

describe('health endpoints', () => {
  let app: INestApplication;
  let server: TestApp['server'];

  beforeAll(async () => {
    ({ app, server } = await createApp());
  });

  afterAll(async () => {
    await closeApp(app);
  });

  it('reports liveness without touching dependencies', async () => {
    const response = await request(server).get('/health/live').expect(200);
    expect(response.body.status).toBe('ok');
    expect(typeof response.body.uptimeSeconds).toBe('number');
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('reports readiness for db, redis and s3', async () => {
    const response = await request(server).get('/health/ready').expect(200);
    expect(response.body).toEqual({
      status: 'ok',
      checks: { db: 'ok', redis: 'ok', s3: 'ok' },
    });
  });

  it('serves Swagger UI and its OpenAPI document outside the versioned prefix', async () => {
    const ui = await request(server).get('/api/docs').expect(200);
    expect(ui.text).toContain('swagger-ui');

    const document = await request(server).get('/api/docs-json').expect(200);
    expect(document.body.info.title).toBe('AFTERCARE API');
    expect(document.body.paths['/api/v1/auth/login']).toBeTruthy();
  });
});
