import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  aiEvaluations,
  aiExecutions,
  aiModels,
  aiProviders,
  aiSessions,
  aiToolCalls,
  db,
  files,
} from '@aftercare/db';
import type { TestApp } from './helpers';

let helpers: typeof import('./helpers');

// Set before the app module validates env so this file can exercise the
// enabled adapter while the rest of the suite runs with AI disabled.
process.env.AI_ENABLED = 'true';
process.env.TEST_AI_KEY = 'test-key';

describe('phase 2b AI enabled adapter', () => {
  let app: INestApplication;
  let server: TestApp['server'];
  let org: string;
  let ownerEmail: string;
  let aiServer: Server;

  beforeAll(async () => {
    aiServer = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ message: { content: 'Read-only answer from the fake provider.' } }],
        usage: { prompt_tokens: 20, completion_tokens: 8 },
      }));
    });
    await new Promise<void>((resolve) => aiServer.listen(0, '127.0.0.1', resolve));
    const address = aiServer.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    process.env.TEST_AI_BASE_URL = `http://127.0.0.1:${port}`;

    helpers = await import('./helpers');
    ({ app, server } = await helpers.createApp());
    org = await helpers.createOrganization('p2b-ai');
    ownerEmail = `p2b-ai-${randomUUID().slice(0, 8)}@example.test`;
    await helpers.createUser(org, ownerEmail, { roleKey: 'ORG_OWNER' });
  });

  afterAll(async () => {
    await db.delete(aiEvaluations).where(eq(aiEvaluations.organizationId, org));
    await db.delete(aiToolCalls).where(eq(aiToolCalls.organizationId, org));
    await db.delete(aiExecutions).where(eq(aiExecutions.organizationId, org));
    await db.delete(aiSessions).where(eq(aiSessions.organizationId, org));
    await db.delete(aiModels).where(eq(aiModels.organizationId, org));
    await db.delete(aiProviders).where(eq(aiProviders.organizationId, org));
    await db.delete(files).where(eq(files.organizationId, org));
    await helpers.cleanupOrganization(org);
    await helpers.closeApp(app);
    await new Promise<void>((resolve) => aiServer.close(() => resolve()));
    delete process.env.AI_ENABLED;
    delete process.env.TEST_AI_KEY;
    delete process.env.TEST_AI_BASE_URL;
  });

  it('chats through an OpenAI-compatible provider and records usage', async () => {
    const owner = await helpers.login(server, ownerEmail);
    const auth = { 'x-csrf-token': owner.csrf };
    const readiness = await owner.agent.get('/api/v1/ai/readiness').expect(200);
    expect(readiness.body.data.enabled, JSON.stringify(readiness.body)).toBe(true);

    const provider = await owner.agent.post('/api/v1/ai/providers').set(auth).send({
      name: 'Local fake', kind: 'OPENAI_COMPATIBLE', baseUrl: process.env.TEST_AI_BASE_URL,
      credentialRef: 'TEST_AI_KEY', isActive: 'true',
    }).expect(201);
    await owner.agent.post('/api/v1/ai/models').set(auth).send({
      providerId: provider.body.data.id, name: 'fake-model', maxTokens: 256,
      inputCostPer1k: '0.01', outputCostPer1k: '0.02', isDefault: 'true',
    }).expect(201);

    const chat = await owner.agent.post('/api/v1/ai/chat').set(auth).send({ message: 'What is the SLA status?' }).expect(201);
    expect(chat.body.data.message).toContain('Read-only answer');
    expect(chat.body.data.usage.inputTokens).toBe(20);
    await owner.agent.get(`/api/v1/ai/sessions/${chat.body.data.sessionId}/executions`).expect(200);
    await owner.agent.post(`/api/v1/ai/executions/${chat.body.data.executionId}/feedback`).set(auth).send({ rating: 5 }).expect(201);
    const usage = await owner.agent.get('/api/v1/ai/usage').expect(200);
    expect(usage.body.data.executions).toBeGreaterThanOrEqual(1);
  });
});

