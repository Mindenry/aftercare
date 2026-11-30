import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SessionUser } from '@aftercare/shared';
import { and, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import {
  aiEvaluations,
  aiExecutions,
  aiModels,
  aiProviders,
  aiSessions,
  aiToolCalls,
  inventoryBalances,
  knowledgeArticles,
  organizations,
  parts,
  productRegistrations,
  serviceCases,
  slaInstances,
  users,
  warrantyRegistrations,
  workOrders,
  type Database,
} from '@aftercare/db';
import { ApiException } from '../common/api-error';
import { DB } from '../common/platform/tokens';
import { newId } from '../common/ids';
import { markAudited } from '../common/async-context';
import { AuditService } from '../audit/audit.service';
import { TenancyService } from '../tenancy/tenancy.service';
import { normalizePagination, pageOf } from '../common/pagination';
import type {
  ChatDto,
  FeedbackDto,
  ModelDto,
  ModelQueryDto,
  ProviderDto,
  ProviderQueryDto,
  UpdateModelDto,
  UpdateProviderDto,
  UsageQueryDto,
} from './dto/ai.dto';

const bool = (value: string | undefined): boolean | undefined =>
  value === undefined ? undefined : value === 'true' || value === '1';

const TOOLS = [
  { name: 'case_summary', description: 'Read a service case by id', readOnly: true, inputSchema: { type: 'object', properties: { caseId: { type: 'string' } }, required: ['caseId'] } },
  { name: 'work_order_summary', description: 'Read a work order by id', readOnly: true, inputSchema: { type: 'object', properties: { workOrderId: { type: 'string' } }, required: ['workOrderId'] } },
  { name: 'product_lookup', description: 'Read a product and its registration', readOnly: true, inputSchema: { type: 'object', properties: { productId: { type: 'string' } }, required: ['productId'] } },
  { name: 'warranty_lookup', description: 'Read warranty state for a registration', readOnly: true, inputSchema: { type: 'object', properties: { productRegistrationId: { type: 'string' } }, required: ['productRegistrationId'] } },
  { name: 'inventory_availability', description: 'Read on-hand stock for a part', readOnly: true, inputSchema: { type: 'object', properties: { partId: { type: 'string' } }, required: ['partId'] } },
  { name: 'knowledge_search', description: 'Search published knowledge articles', readOnly: true, inputSchema: { type: 'object', properties: { q: { type: 'string' } }, required: ['q'] } },
  { name: 'sla_status', description: 'Read the SLA instance for a case', readOnly: true, inputSchema: { type: 'object', properties: { caseId: { type: 'string' } }, required: ['caseId'] } },
];

interface ResolvedModel {
  provider: typeof aiProviders.$inferSelect;
  model: typeof aiModels.$inferSelect;
}

@Injectable()
export class AiService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly config: ConfigService,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
  ) {}

  private org(user: SessionUser): string {
    return this.tenancy.organizationId(user);
  }

  tools() {
    return { tools: TOOLS };
  }

  // ---- providers ----
  async listProviders(user: SessionUser, query: ProviderQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'name');
    const conditions = [eq(aiProviders.organizationId, organizationId)];
    if (query.isActive !== undefined) conditions.push(eq(aiProviders.isActive, bool(query.isActive) ?? false));
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(aiProviders).where(where).orderBy(aiProviders.name).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(aiProviders).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createProvider(user: SessionUser, dto: ProviderDto) {
    const organizationId = this.org(user);
    if (dto.credentialRef && !process.env[dto.credentialRef]) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Credential environment variable is not set', { field: 'credentialRef' });
    }
    const id = newId();
    await this.db.insert(aiProviders).values({
      id, organizationId, name: dto.name, kind: dto.kind,
      baseUrl: dto.baseUrl ?? null, credentialRef: dto.credentialRef ?? null,
      isActive: bool(dto.isActive) ?? false,
    });
    await this.audit.record({ action: 'ai_provider.created', organizationId, entityType: 'ai_provider', entityId: id, after: dto });
    markAudited();
    return this.getProvider(user, id);
  }

  async getProvider(user: SessionUser, id: string) {
    const [row] = await this.db.select().from(aiProviders)
      .where(and(eq(aiProviders.id, id), eq(aiProviders.organizationId, this.org(user)))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'AI provider not found');
    return row;
  }

  async updateProvider(user: SessionUser, id: string, dto: UpdateProviderDto) {
    const before = await this.getProvider(user, id);
    if (dto.credentialRef && !process.env[dto.credentialRef]) {
      throw new ApiException('VALIDATION_FAILED', 400, 'Credential environment variable is not set', { field: 'credentialRef' });
    }
    await this.db.update(aiProviders).set({
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.baseUrl !== undefined ? { baseUrl: dto.baseUrl } : {}),
      ...(dto.credentialRef !== undefined ? { credentialRef: dto.credentialRef } : {}),
      ...(dto.isActive !== undefined ? { isActive: bool(dto.isActive) ?? false } : {}),
    }).where(eq(aiProviders.id, id));
    await this.audit.record({ action: 'ai_provider.updated', organizationId: before.organizationId, entityType: 'ai_provider', entityId: id, before, after: dto });
    markAudited();
    return this.getProvider(user, id);
  }

  async removeProvider(user: SessionUser, id: string): Promise<void> {
    const before = await this.getProvider(user, id);
    const [used] = await this.db.select({ count: sql<number>`count(*)` }).from(aiExecutions)
      .innerJoin(aiModels, eq(aiExecutions.modelId, aiModels.id))
      .where(eq(aiModels.providerId, id));
    if (Number(used?.count ?? 0) > 0) throw new ApiException('CONFLICT', 409, 'Provider has executions');
    await this.db.delete(aiProviders).where(eq(aiProviders.id, id));
    await this.audit.record({ action: 'ai_provider.deleted', organizationId: before.organizationId, entityType: 'ai_provider', entityId: id, before });
    markAudited();
  }

  // ---- models ----
  async listModels(user: SessionUser, query: ModelQueryDto) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'name');
    const conditions = [eq(aiModels.organizationId, organizationId)];
    if (query.providerId) conditions.push(eq(aiModels.providerId, query.providerId));
    if (query.isDefault !== undefined) conditions.push(eq(aiModels.isDefault, bool(query.isDefault) ?? false));
    const where = and(...conditions);
    const [rows, total] = await Promise.all([
      this.db.select().from(aiModels).where(where).orderBy(aiModels.name).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(aiModels).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async createModel(user: SessionUser, dto: ModelDto) {
    const organizationId = this.org(user);
    await this.getProvider(user, dto.providerId);
    const id = newId();
    await this.db.transaction(async (tx) => {
      if (bool(dto.isDefault)) {
        await tx.update(aiModels).set({ isDefault: false }).where(eq(aiModels.organizationId, organizationId));
      }
      await tx.insert(aiModels).values({
        id, organizationId, providerId: dto.providerId, name: dto.name,
        maxTokens: dto.maxTokens ?? null,
        inputCostPer1k: dto.inputCostPer1k ?? null,
        outputCostPer1k: dto.outputCostPer1k ?? null,
        isDefault: bool(dto.isDefault) ?? false,
      });
      await this.audit.record({
        action: 'ai_model.created', organizationId, entityType: 'ai_model', entityId: id, after: dto,
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();
    return this.getModel(user, id);
  }

  async getModel(user: SessionUser, id: string) {
    const [row] = await this.db.select().from(aiModels)
      .where(and(eq(aiModels.id, id), eq(aiModels.organizationId, this.org(user)))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'AI model not found');
    return row;
  }

  async updateModel(user: SessionUser, id: string, dto: UpdateModelDto) {
    const before = await this.getModel(user, id);
    await this.db.transaction(async (tx) => {
      if (bool(dto.isDefault)) {
        await tx.update(aiModels).set({ isDefault: false }).where(eq(aiModels.organizationId, before.organizationId));
      }
      await tx.update(aiModels).set({
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.maxTokens !== undefined ? { maxTokens: dto.maxTokens } : {}),
        ...(dto.inputCostPer1k !== undefined ? { inputCostPer1k: dto.inputCostPer1k } : {}),
        ...(dto.outputCostPer1k !== undefined ? { outputCostPer1k: dto.outputCostPer1k } : {}),
        ...(dto.isDefault !== undefined ? { isDefault: bool(dto.isDefault) ?? false } : {}),
      }).where(eq(aiModels.id, id));
      await this.audit.record({
        action: 'ai_model.updated', organizationId: before.organizationId, entityType: 'ai_model', entityId: id, before, after: dto,
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();
    return this.getModel(user, id);
  }

  async removeModel(user: SessionUser, id: string): Promise<void> {
    const before = await this.getModel(user, id);
    if (before.isDefault) throw new ApiException('CONFLICT', 409, 'Default model cannot be deleted');
    await this.db.delete(aiModels).where(eq(aiModels.id, id));
    await this.audit.record({ action: 'ai_model.deleted', organizationId: before.organizationId, entityType: 'ai_model', entityId: id, before });
    markAudited();
  }

  // ---- chat ----
  async chat(user: SessionUser, dto: ChatDto) {
    const organizationId = this.org(user);
    const enabled = this.config.get<boolean>('AI_ENABLED') ?? false;
    const [org] = await this.db.select({ settings: organizations.settings }).from(organizations)
      .where(eq(organizations.id, organizationId)).limit(1);
    const settings = (org?.settings as Record<string, unknown> | null) ?? {};
    if (!enabled || settings.aiEnabled === false) {
      throw new ApiException('SERVICE_UNAVAILABLE', 503, 'AI is not configured', { retryable: false });
    }
    const resolved = await this.resolveModel(organizationId);
    const sessionId = dto.sessionId
      ? (await this.requireSession(user, dto.sessionId)).id
      : await this.createSession(user, dto.message);
    const context = await this.buildContext(user, dto.context);
    const started = Date.now();
    const executionId = newId();

    const prompt = [
      'You are the AFTERCARE service assistant. You have read-only context. Never claim to change warranty, stock, money, or work-order state.',
      context.summary ? `Context:\n${context.summary}` : 'No case context supplied.',
      `User question:\n${dto.message}`,
    ].join('\n\n');

    let responseText = '';
    let inputTokens = 0;
    let outputTokens = 0;
    let status = 'SUCCESS';
    let error: string | null = null;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Number(this.config.get<string>('AI_TIMEOUT_MS') ?? 60000));
    try {
      const result = await this.callProvider(resolved, prompt, controller.signal);
      responseText = result.text;
      inputTokens = result.inputTokens;
      outputTokens = result.outputTokens;
    } catch (caught) {
      status = 'ERROR';
      error = caught instanceof Error ? caught.message.slice(0, 1000) : 'unknown error';
    } finally {
      clearTimeout(timeout);
    }

    const latencyMs = Date.now() - started;
    const cost = this.cost(resolved, inputTokens, outputTokens);
    await this.db.transaction(async (tx) => {
      await tx.insert(aiExecutions).values({
        id: executionId,
        organizationId,
        sessionId,
        userId: user.id,
        modelId: resolved.model.id,
        feature: 'assistant_chat',
        inputTokens,
        outputTokens,
        costUsd: cost,
        latencyMs,
        status,
        promptExcerpt: prompt.slice(0, 2000),
        responseExcerpt: responseText.slice(0, 2000),
        error,
      });
      if (context.toolCalls.length > 0) {
        await tx.insert(aiToolCalls).values(context.toolCalls.map((call) => ({
          id: newId(), organizationId, executionId,
          toolName: call.name, arguments: call.arguments, resultSummary: call.resultSummary, status: 'SUCCESS',
        })));
      }
      await this.audit.record({
        action: 'ai.execution.completed', organizationId, entityType: 'ai_execution', entityId: executionId,
        after: { status, modelId: resolved.model.id, latencyMs, inputTokens, outputTokens },
      }, tx as unknown as Pick<Database, 'insert'>);
    });
    markAudited();

    if (status === 'ERROR') {
      const timedOut = error?.includes('aborted') || error?.includes('timeout');
      throw new ApiException('SERVICE_UNAVAILABLE', 503, timedOut ? 'AI request timed out' : 'AI provider request failed', {
        retryable: true, executionId,
      });
    }

    return {
      executionId,
      sessionId,
      message: responseText,
      toolCalls: context.toolCalls,
      usage: { inputTokens, outputTokens, costUsd: cost },
    };
  }

  private async resolveModel(organizationId: string): Promise<ResolvedModel> {
    const [row] = await this.db.select({ provider: aiProviders, model: aiModels })
      .from(aiModels)
      .innerJoin(aiProviders, eq(aiModels.providerId, aiProviders.id))
      .where(and(
        eq(aiModels.organizationId, organizationId),
        eq(aiModels.isDefault, true),
        eq(aiProviders.isActive, true),
      )).limit(1);
    if (!row) throw new ApiException('SERVICE_UNAVAILABLE', 503, 'AI is not configured', { retryable: false });
    return row;
  }

  private async callProvider(resolved: ResolvedModel, prompt: string, signal: AbortSignal): Promise<{ text: string; inputTokens: number; outputTokens: number }> {
    const key = resolved.provider.credentialRef ? process.env[resolved.provider.credentialRef] : undefined;
    if (!key) throw new Error('AI provider credential is missing');
    const baseUrl = (resolved.provider.baseUrl ?? (resolved.provider.kind === 'ANTHROPIC' ? 'https://api.anthropic.com' : 'https://api.openai.com/v1')).replace(/\/$/, '');

    if (resolved.provider.kind === 'ANTHROPIC') {
      const response = await fetch(`${baseUrl}/v1/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({
          model: resolved.model.name,
          max_tokens: resolved.model.maxTokens ?? 1024,
          messages: [{ role: 'user', content: prompt }],
        }),
        signal,
      });
      if (!response.ok) throw new Error(`provider returned ${response.status}`);
      const body = await response.json() as { content?: Array<{ text?: string }>; usage?: { input_tokens?: number; output_tokens?: number } };
      return {
        text: body.content?.map((entry) => entry.text ?? '').join('\n') ?? '',
        inputTokens: body.usage?.input_tokens ?? 0,
        outputTokens: body.usage?.output_tokens ?? 0,
      };
    }

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: resolved.model.name,
        max_tokens: resolved.model.maxTokens ?? 1024,
        messages: [{ role: 'system', content: 'You are a read-only service assistant.' }, { role: 'user', content: prompt }],
      }),
      signal,
    });
    if (!response.ok) throw new Error(`provider returned ${response.status}`);
    const body = await response.json() as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    return {
      text: body.choices?.[0]?.message?.content ?? '',
      inputTokens: body.usage?.prompt_tokens ?? 0,
      outputTokens: body.usage?.completion_tokens ?? 0,
    };
  }

  private cost(resolved: ResolvedModel, inputTokens: number, outputTokens: number): string {
    const input = Number(resolved.model.inputCostPer1k ?? 0) * (inputTokens / 1000);
    const output = Number(resolved.model.outputCostPer1k ?? 0) * (outputTokens / 1000);
    return (input + output).toFixed(6);
  }

  private async buildContext(user: SessionUser, context: ChatDto['context']) {
    const organizationId = this.org(user);
    const lines: string[] = [];
    const toolCalls: Array<{ name: string; arguments: Record<string, unknown>; resultSummary: string }> = [];
    if (!context) return { summary: '', toolCalls };

    if (context.caseId) {
      const [row] = await this.db.select({
        caseNumber: serviceCases.caseNumber, subject: serviceCases.subject, status: serviceCases.status,
        priority: serviceCases.priority, category: serviceCases.category,
      }).from(serviceCases).where(and(eq(serviceCases.id, context.caseId), eq(serviceCases.organizationId, organizationId))).limit(1);
      if (!row) throw new ApiException('CONFLICT', 409, 'Case context is outside the organization', { field: 'context.caseId' });
      lines.push(`Case ${row.caseNumber}: ${row.subject} (${row.status}, ${row.priority}, ${row.category})`);
      toolCalls.push({ name: 'case_summary', arguments: { caseId: context.caseId }, resultSummary: `${row.caseNumber} ${row.status}` });
      const [sla] = await this.db.select({ status: slaInstances.status, resolutionDueAt: slaInstances.resolutionDueAt })
        .from(slaInstances).where(eq(slaInstances.caseId, context.caseId)).limit(1);
      if (sla) {
        lines.push(`SLA: ${sla.status}, due ${sla.resolutionDueAt?.toISOString() ?? 'none'}`);
        toolCalls.push({ name: 'sla_status', arguments: { caseId: context.caseId }, resultSummary: sla.status });
      }
    }
    if (context.workOrderId) {
      const [row] = await this.db.select({ woNumber: workOrders.woNumber, status: workOrders.status, title: workOrders.title })
        .from(workOrders).where(and(eq(workOrders.id, context.workOrderId), eq(workOrders.organizationId, organizationId))).limit(1);
      if (!row) throw new ApiException('CONFLICT', 409, 'Work order context is outside the organization', { field: 'context.workOrderId' });
      lines.push(`Work order ${row.woNumber}: ${row.title} (${row.status})`);
      toolCalls.push({ name: 'work_order_summary', arguments: { workOrderId: context.workOrderId }, resultSummary: `${row.woNumber} ${row.status}` });
    }
    if (context.knowledgeArticleId) {
      const [row] = await this.db.select({ title: knowledgeArticles.title, status: knowledgeArticles.status })
        .from(knowledgeArticles).where(and(eq(knowledgeArticles.id, context.knowledgeArticleId), eq(knowledgeArticles.organizationId, organizationId))).limit(1);
      if (!row) throw new ApiException('CONFLICT', 409, 'Article context is outside the organization', { field: 'context.knowledgeArticleId' });
      lines.push(`Knowledge article: ${row.title} (${row.status})`);
      toolCalls.push({ name: 'knowledge_search', arguments: { q: row.title }, resultSummary: row.title });
    }
    return { summary: lines.join('\n'), toolCalls };
  }

  private async createSession(user: SessionUser, message: string) {
    const id = newId();
    await this.db.insert(aiSessions).values({
      id, organizationId: this.org(user), userId: user.id, title: message.slice(0, 200),
    });
    return id;
  }

  private async requireSession(user: SessionUser, id: string) {
    const [row] = await this.db.select().from(aiSessions)
      .where(and(eq(aiSessions.id, id), eq(aiSessions.organizationId, this.org(user)), eq(aiSessions.userId, user.id))).limit(1);
    if (!row) throw new ApiException('NOT_FOUND', 404, 'AI session not found');
    return row;
  }

  async listSessions(user: SessionUser, query: { page?: number; pageSize?: number }) {
    const organizationId = this.org(user);
    const p = normalizePagination(query, 'createdAt');
    const where = and(eq(aiSessions.organizationId, organizationId), eq(aiSessions.userId, user.id));
    const [rows, total] = await Promise.all([
      this.db.select().from(aiSessions).where(where).orderBy(desc(aiSessions.createdAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(aiSessions).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async getSession(user: SessionUser, id: string) {
    return this.requireSession(user, id);
  }

  async removeSession(user: SessionUser, id: string): Promise<void> {
    const session = await this.requireSession(user, id);
    await this.db.delete(aiSessions).where(eq(aiSessions.id, id));
    await this.audit.record({ action: 'ai_session.deleted', organizationId: session.organizationId, entityType: 'ai_session', entityId: id });
    markAudited();
  }

  async executions(user: SessionUser, sessionId: string, query: { page?: number; pageSize?: number }) {
    await this.requireSession(user, sessionId);
    const p = normalizePagination(query, 'createdAt');
    const where = and(eq(aiExecutions.sessionId, sessionId), eq(aiExecutions.userId, user.id));
    const [rows, total] = await Promise.all([
      this.db.select().from(aiExecutions).where(where).orderBy(desc(aiExecutions.createdAt)).limit(p.pageSize).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)` }).from(aiExecutions).where(where),
    ]);
    return pageOf(rows, Number(total[0]?.count ?? 0), p);
  }

  async executionFeedback(user: SessionUser, executionId: string, dto: FeedbackDto) {
    const [execution] = await this.db.select().from(aiExecutions)
      .where(and(eq(aiExecutions.id, executionId), eq(aiExecutions.organizationId, this.org(user)), eq(aiExecutions.userId, user.id))).limit(1);
    if (!execution) throw new ApiException('NOT_FOUND', 404, 'AI execution not found');
    const id = newId();
    await this.db.insert(aiEvaluations).values({
      id, organizationId: execution.organizationId, executionId,
      rating: dto.rating, notes: dto.notes ?? null, createdBy: user.id,
    });
    await this.audit.record({ action: 'ai.evaluation.created', organizationId: execution.organizationId, entityType: 'ai_evaluation', entityId: id, after: { rating: dto.rating } });
    markAudited();
    const [row] = await this.db.select().from(aiEvaluations).where(eq(aiEvaluations.id, id)).limit(1);
    return row;
  }

  async usage(user: SessionUser, query: UsageQueryDto) {
    const organizationId = this.org(user);
    const conditions = [eq(aiExecutions.organizationId, organizationId)];
    if (query.from) conditions.push(gte(aiExecutions.createdAt, new Date(query.from)));
    if (query.to) conditions.push(lte(aiExecutions.createdAt, new Date(query.to)));
    if (query.userId) conditions.push(eq(aiExecutions.userId, query.userId));
    if (query.feature) conditions.push(eq(aiExecutions.feature, query.feature));
    const [row] = await this.db.select({
      executions: sql<number>`count(*)`,
      inputTokens: sql<number>`COALESCE(SUM(input_tokens), 0)`,
      outputTokens: sql<number>`COALESCE(SUM(output_tokens), 0)`,
      costUsd: sql<string>`COALESCE(SUM(cost_usd), 0)`,
    }).from(aiExecutions).where(and(...conditions));
    return {
      executions: Number(row?.executions ?? 0),
      inputTokens: Number(row?.inputTokens ?? 0),
      outputTokens: Number(row?.outputTokens ?? 0),
      costUsd: Number(row?.costUsd ?? 0).toFixed(6),
    };
  }

  /** Real adapter ping used by tests with AI_ENABLED=false. */
  async readiness(user: SessionUser) {
    this.tenancy.organizationId(user);
    const enabled = this.config.get<boolean>('AI_ENABLED') ?? false;
    const [row] = await this.db.select({ count: sql<number>`count(*)` }).from(aiProviders)
      .where(and(eq(aiProviders.organizationId, this.org(user)), eq(aiProviders.isActive, true)));
    return { enabled, providers: Number(row?.count ?? 0) };
  }
}
