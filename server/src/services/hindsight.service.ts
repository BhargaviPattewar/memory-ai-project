import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { HindsightClient } from '@vectorize-io/hindsight-client';
import { MemoryOperationStatus, MemoryOperationType } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';

export interface RecalledMemory {
  id: string;
  text: string;
  type?: string | null;
  context?: string | null;
  occurredAt?: string | null;
  tags?: string[];
  metadata?: Record<string, unknown>;
  score?: number;
}

export interface RetainMemoryInput {
  customerId: string;
  bankId: string;
  content: string;
  context?: string;
  tags?: string[];
  metadata?: Record<string, string>;
  idempotencyKey?: string;
}

export interface RetainMemoryResult {
  retained: boolean;
  mode: 'live' | 'fallback';
  bankId: string;
  duplicateSkipped?: boolean;
  error?: string;
}

export interface RecallMemoriesResult {
  memories: RecalledMemory[];
  mode: 'live' | 'fallback';
  bankId: string;
  degraded: boolean;
  error?: string;
}

export interface ReflectResult {
  text: string;
  mode: 'live' | 'fallback';
  degraded: boolean;
}

interface FallbackMemoryRecord {
  id: string;
  bankId: string;
  text: string;
  type: string;
  context?: string;
  tags: string[];
  metadata: Record<string, string>;
  occurredAt: string;
}

type FallbackStore = Record<string, FallbackMemoryRecord[]>;

const FALLBACK_STORE_PATH = path.resolve(process.cwd(), '.hindsight-dev-store.json');

const DEFAULT_ALEX_MEMORIES: FallbackMemoryRecord[] = [
  {
    id: 'mem-alex-001',
    bankId: 'memoryai-customer-alex-rivera',
    text: 'Customer Alex Rivera previously reported delayed order ORD-1042 (Studio Pro Wireless Headphones, UPS).',
    type: 'experience',
    context: 'Previous delivery complaint in Session 1',
    tags: ['category:delivery', 'order:ORD-1042', 'complaint'],
    metadata: { orderId: 'ORD-1042', category: 'delivery', strategy: 'complaint' },
    occurredAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'mem-alex-002',
    bankId: 'memoryai-customer-alex-rivera',
    text: 'Solution offered for delayed order ORD-1042: Standard carrier tracking link. Outcome: UNSUCCESSFUL — customer reported the tracking link did not help because the package remained stuck.',
    type: 'observation',
    context: 'Customer feedback on solution_tracking_link',
    tags: ['category:delivery', 'strategy:tracking_link', 'outcome:unsuccessful'],
    metadata: { orderId: 'ORD-1042', strategy: 'tracking_link', outcome: 'unsuccessful' },
    occurredAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000 + 30000).toISOString(),
  },
  {
    id: 'mem-alex-003',
    bankId: 'memoryai-customer-alex-rivera',
    text: 'Solution offered for delayed order ORD-1042: Escalation to Delivery Operations team. Outcome: SUCCESSFUL — delivery team coordinated with UPS and resolved the delay.',
    type: 'observation',
    context: 'Customer feedback on solution_delivery_escalation',
    tags: ['category:delivery', 'strategy:delivery_escalation', 'outcome:successful'],
    metadata: { orderId: 'ORD-1042', strategy: 'delivery_escalation', outcome: 'successful' },
    occurredAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000 + 90000).toISOString(),
  },
];

function sanitizeBankId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase();
}

export function buildCustomerBankId(customerId: string): string {
  return sanitizeBankId(`${env.HINDSIGHT_BANK_PREFIX}-${customerId}`);
}

class HindsightService {
  private client: HindsightClient | null = null;
  private ensuredBanks = new Set<string>();
  private writeLock: Promise<void> = Promise.resolve();

  constructor() {
    if (env.HINDSIGHT_API_URL) {
      this.client = new HindsightClient({
        baseUrl: env.HINDSIGHT_API_URL,
        apiKey: env.HINDSIGHT_API_KEY || undefined,
      });
    }
  }

  public isLiveConfigured(): boolean {
    return Boolean(this.client && env.HINDSIGHT_API_URL);
  }

  private async readFallbackStore(): Promise<FallbackStore> {
    try {
      const raw = await fs.readFile(FALLBACK_STORE_PATH, 'utf8');
      return JSON.parse(raw) as FallbackStore;
    } catch {
      const initial: FallbackStore = {
        'memoryai-customer-alex-rivera': [...DEFAULT_ALEX_MEMORIES],
      };
      await this.writeFallbackStore(initial);
      return initial;
    }
  }

  private async writeFallbackStore(store: FallbackStore): Promise<void> {
    this.writeLock = this.writeLock.then(async () => {
      await fs.writeFile(FALLBACK_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
    });
    await this.writeLock;
  }

  private async logOperation(params: {
    customerId?: string;
    bankId: string;
    operation: MemoryOperationType;
    status: MemoryOperationStatus;
    mode: 'live' | 'fallback';
    queryOrSummary?: string;
    latencyMs?: number;
    errorMessage?: string;
    idempotencyKey?: string;
  }): Promise<void> {
    try {
      await prisma.memoryOperationLog.create({
        data: {
          customerId: params.customerId,
          bankId: params.bankId,
          operation: params.operation,
          status: params.status,
          mode: params.mode,
          queryOrSummary: params.queryOrSummary?.slice(0, 500),
          latencyMs: params.latencyMs,
          errorMessage: params.errorMessage?.slice(0, 500),
          idempotencyKey: params.idempotencyKey,
        },
      });
    } catch (err) {
      console.error('[HindsightService] Failed to write MemoryOperationLog:', err);
    }
  }

  private async withRetry<T>(fn: () => Promise<T>, attempts = 2): Promise<T> {
    let lastError: unknown;
    for (let i = 0; i < attempts; i++) {
      try {
        return await fn();
      } catch (err) {
        lastError = err;
        if (i < attempts - 1) {
          await new Promise((resolve) => setTimeout(resolve, 350 * (i + 1)));
        }
      }
    }
    throw lastError;
  }

  public async ensureCustomerBank(bankId: string, customerName?: string): Promise<void> {
    if (!this.client || this.ensuredBanks.has(bankId)) return;
    try {
      await this.client.createBank(bankId, {
        name: customerName ? `MemoryAI Customer - ${customerName}` : `MemoryAI Bank ${bankId}`,
        retainMission:
          'Extract customer support complaints, preferences, offered solutions, and whether each solution succeeded or failed. Never retain passwords or payment secrets.',
        reflectMission:
          'Provide accurate, empathetic customer support context summarizing past complaints, failed attempts to avoid repeating, and effective resolutions.',
        enableObservations: true,
      });
      this.ensuredBanks.add(bankId);
    } catch (err) {
      console.warn(`[HindsightService] createBank warning for ${bankId}:`, err);
    }
  }

  public async retainMemory(input: RetainMemoryInput): Promise<RetainMemoryResult> {
    const start = Date.now();
    const bankId = sanitizeBankId(input.bankId);

    if (input.idempotencyKey) {
      const existing = await prisma.memoryOperationLog.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing && existing.status !== MemoryOperationStatus.FAILED) {
        return {
          retained: true,
          mode: existing.mode === 'live' ? 'live' : 'fallback',
          bankId,
          duplicateSkipped: true,
        };
      }
    }

    if (this.client) {
      try {
        await this.ensureCustomerBank(bankId);
        const operationUuid = input.idempotencyKey
          ? crypto.createHash('md5').update(input.idempotencyKey).digest('hex')
          : undefined;

        await this.client.retain(bankId, input.content, {
          timestamp: new Date(),
          context: input.context,
          metadata: input.metadata,
          tags: input.tags,
          async: Boolean(operationUuid),
          ...(operationUuid ? { operationId: operationUuid } : {}),
        });

        await this.logOperation({
          customerId: input.customerId,
          bankId,
          operation: MemoryOperationType.RETAIN,
          status: MemoryOperationStatus.SUCCESS,
          mode: 'live',
          queryOrSummary: input.content,
          latencyMs: Date.now() - start,
          idempotencyKey: input.idempotencyKey,
        });

        return { retained: true, mode: 'live', bankId };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Hindsight retain failed';
        await this.logOperation({
          customerId: input.customerId,
          bankId,
          operation: MemoryOperationType.RETAIN,
          status: MemoryOperationStatus.FAILED,
          mode: 'live',
          queryOrSummary: input.content,
          latencyMs: Date.now() - start,
          errorMessage: message,
        });

        if (!env.ALLOW_DEV_MOCKS) {
          return { retained: false, mode: 'live', bankId, error: message };
        }
      }
    }

    if (!env.ALLOW_DEV_MOCKS) {
      const message = 'Hindsight service is not configured';
      await this.logOperation({
        customerId: input.customerId,
        bankId,
        operation: MemoryOperationType.RETAIN,
        status: MemoryOperationStatus.FAILED,
        mode: 'fallback',
        queryOrSummary: input.content,
        latencyMs: Date.now() - start,
        errorMessage: message,
      });
      return { retained: false, mode: 'fallback', bankId, error: message };
    }

    // Development fallback store (explicitly tracked as mode='fallback')
    const store = await this.readFallbackStore();
    const list = store[bankId] ?? [];
    const normalized = input.content.trim().toLowerCase();
    const duplicate = list.some((item) => item.text.trim().toLowerCase() === normalized);

    if (!duplicate) {
      list.push({
        id: `mem-${crypto.randomUUID().slice(0, 8)}`,
        bankId,
        text: input.content,
        type: input.metadata?.outcome ? 'observation' : 'experience',
        context: input.context,
        tags: input.tags ?? [],
        metadata: input.metadata ?? {},
        occurredAt: new Date().toISOString(),
      });
      store[bankId] = list;
      await this.writeFallbackStore(store);
    }

    await this.logOperation({
      customerId: input.customerId,
      bankId,
      operation: MemoryOperationType.RETAIN,
      status: MemoryOperationStatus.FALLBACK,
      mode: 'fallback',
      queryOrSummary: input.content,
      latencyMs: Date.now() - start,
      idempotencyKey: input.idempotencyKey,
    });

    return {
      retained: true,
      mode: 'fallback',
      bankId,
      duplicateSkipped: duplicate,
    };
  }

  public async recallMemories(params: {
    customerId: string;
    bankId: string;
    query: string;
    tags?: string[];
    limit?: number;
  }): Promise<RecallMemoriesResult> {
    const start = Date.now();
    const bankId = sanitizeBankId(params.bankId);
    const limit = params.limit ?? 8;

    if (this.client) {
      try {
        const res = await this.withRetry(() =>
          this.client!.recall(bankId, params.query, {
            budget: 'mid',
            maxTokens: 2048,
            tags: params.tags,
            tagsMatch: 'any',
            includeEntities: true,
          })
        );

        const memories: RecalledMemory[] = (res.results ?? []).slice(0, limit).map((item) => ({
          id: item.id,
          text: item.text,
          type: item.type,
          context: item.context,
          occurredAt: item.occurred_start ?? item.mentioned_at,
          tags: item.tags ?? undefined,
          metadata: item.metadata ?? undefined,
        }));

        await this.logOperation({
          customerId: params.customerId,
          bankId,
          operation: MemoryOperationType.RECALL,
          status: MemoryOperationStatus.SUCCESS,
          mode: 'live',
          queryOrSummary: params.query,
          latencyMs: Date.now() - start,
        });

        return { memories, mode: 'live', bankId, degraded: false };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Hindsight recall failed';
        await this.logOperation({
          customerId: params.customerId,
          bankId,
          operation: MemoryOperationType.RECALL,
          status: MemoryOperationStatus.FAILED,
          mode: 'live',
          queryOrSummary: params.query,
          latencyMs: Date.now() - start,
          errorMessage: message,
        });

        if (!env.ALLOW_DEV_MOCKS) {
          return { memories: [], mode: 'live', bankId, degraded: true, error: message };
        }
      }
    }

    if (!env.ALLOW_DEV_MOCKS) {
      return {
        memories: [],
        mode: 'fallback',
        bankId,
        degraded: true,
        error: 'Hindsight service is not configured',
      };
    }

    // Scoped fallback recall strictly isolated to `bankId`
    const store = await this.readFallbackStore();
    const bankMemories = store[bankId] ?? [];
    const tokens = params.query
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2);

    const scored = bankMemories
      .map((mem) => {
        const haystack = `${mem.text} ${mem.context ?? ''} ${mem.tags.join(' ')}`.toLowerCase();
        let score = 0;
        for (const token of tokens) {
          if (haystack.includes(token)) score += 1;
        }
        // Boost outcome observations so successful/failed solutions surface clearly
        if (mem.type === 'observation') score += 1.5;
        if (params.tags?.some((t) => mem.tags.includes(t))) score += 1.5;
        return { mem, score };
      })
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return new Date(b.mem.occurredAt).getTime() - new Date(a.mem.occurredAt).getTime();
      })
      .slice(0, limit)
      .map(({ mem, score }) => ({
        id: mem.id,
        text: mem.text,
        type: mem.type,
        context: mem.context,
        occurredAt: mem.occurredAt,
        tags: mem.tags,
        metadata: mem.metadata,
        score: Number(score.toFixed(2)),
      }));

    await this.logOperation({
      customerId: params.customerId,
      bankId,
      operation: MemoryOperationType.RECALL,
      status: MemoryOperationStatus.FALLBACK,
      mode: 'fallback',
      queryOrSummary: params.query,
      latencyMs: Date.now() - start,
    });

    return { memories: scored, mode: 'fallback', bankId, degraded: false };
  }

  public async reflectOnCustomer(params: {
    customerId: string;
    bankId: string;
    query: string;
    context?: string;
  }): Promise<ReflectResult> {
    const start = Date.now();
    const bankId = sanitizeBankId(params.bankId);

    if (this.client) {
      try {
        const res = await this.withRetry(() =>
          this.client!.reflect(bankId, params.query, {
            context: params.context,
            budget: 'low',
            includeFacts: true,
          })
        );
        await this.logOperation({
          customerId: params.customerId,
          bankId,
          operation: MemoryOperationType.REFLECT,
          status: MemoryOperationStatus.SUCCESS,
          mode: 'live',
          queryOrSummary: params.query,
          latencyMs: Date.now() - start,
        });
        return { text: res.text, mode: 'live', degraded: false };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Hindsight reflect failed';
        await this.logOperation({
          customerId: params.customerId,
          bankId,
          operation: MemoryOperationType.REFLECT,
          status: MemoryOperationStatus.FAILED,
          mode: 'live',
          queryOrSummary: params.query,
          latencyMs: Date.now() - start,
          errorMessage: message,
        });
      }
    }

    const recalled = await this.recallMemories({
      customerId: params.customerId,
      bankId,
      query: params.query,
      limit: 10,
    });

    const summary =
      recalled.memories.length === 0
        ? 'No long-term memories recorded for this customer yet.'
        : recalled.memories.map((m, idx) => `${idx + 1}. ${m.text}`).join('\n');

    return {
      text: summary,
      mode: 'fallback',
      degraded: recalled.degraded,
    };
  }

  public async listCustomerMemories(params: {
    customerId: string;
    bankId: string;
    limit?: number;
  }): Promise<{ items: RecalledMemory[]; mode: 'live' | 'fallback' }> {
    const bankId = sanitizeBankId(params.bankId);
    const limit = params.limit ?? 30;

    if (this.client) {
      try {
        const res = await this.client.listMemories(bankId, { limit });
        const items: RecalledMemory[] = (res.items ?? []).map((item) => ({
          id: item.id,
          text: item.text ?? '',
          type: item.fact_type ?? null,
          context: item.context ?? null,
          occurredAt: item.date ?? item.mentioned_at ?? null,
          tags: item.tags ?? undefined,
          metadata: item.metadata ?? undefined,
        }));
        return { items, mode: 'live' };
      } catch {
        if (!env.ALLOW_DEV_MOCKS) {
          return { items: [], mode: 'live' };
        }
      }
    }

    const store = await this.readFallbackStore();
    const list = (store[bankId] ?? [])
      .slice()
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
      .slice(0, limit)
      .map((mem) => ({
        id: mem.id,
        text: mem.text,
        type: mem.type,
        context: mem.context,
        occurredAt: mem.occurredAt,
        tags: mem.tags,
        metadata: mem.metadata,
      }));

    return { items: list, mode: 'fallback' };
  }

  public async deleteCustomerBank(params: {
    customerId: string;
    bankId: string;
  }): Promise<{ deleted: boolean; mode: 'live' | 'fallback' }> {
    const start = Date.now();
    const bankId = sanitizeBankId(params.bankId);

    if (this.client) {
      try {
        await this.client.deleteBank(bankId);
        this.ensuredBanks.delete(bankId);
        await this.logOperation({
          customerId: params.customerId,
          bankId,
          operation: MemoryOperationType.DELETE_BANK,
          status: MemoryOperationStatus.SUCCESS,
          mode: 'live',
          queryOrSummary: 'Customer requested personal memory deletion',
          latencyMs: Date.now() - start,
        });
        return { deleted: true, mode: 'live' };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Hindsight deleteBank failed';
        await this.logOperation({
          customerId: params.customerId,
          bankId,
          operation: MemoryOperationType.DELETE_BANK,
          status: MemoryOperationStatus.FAILED,
          mode: 'live',
          errorMessage: message,
          latencyMs: Date.now() - start,
        });
        if (!env.ALLOW_DEV_MOCKS) {
          return { deleted: false, mode: 'live' };
        }
      }
    }

    const store = await this.readFallbackStore();
    delete store[bankId];
    await this.writeFallbackStore(store);

    await this.logOperation({
      customerId: params.customerId,
      bankId,
      operation: MemoryOperationType.DELETE_BANK,
      status: MemoryOperationStatus.FALLBACK,
      mode: 'fallback',
      queryOrSummary: 'Customer requested personal memory deletion (fallback store)',
      latencyMs: Date.now() - start,
    });

    return { deleted: true, mode: 'fallback' };
  }

  public async getStatus(): Promise<{
    configured: boolean;
    reachable: boolean;
    mode: 'live' | 'fallback';
    apiVersion?: string;
    baseUrl?: string;
  }> {
    if (!this.client) {
      return {
        configured: false,
        reachable: false,
        mode: 'fallback',
      };
    }

    try {
      const version = await this.client.getVersion();
      return {
        configured: true,
        reachable: true,
        mode: 'live',
        apiVersion: version.api_version,
        baseUrl: env.HINDSIGHT_API_URL,
      };
    } catch {
      return {
        configured: true,
        reachable: false,
        mode: 'fallback',
        baseUrl: env.HINDSIGHT_API_URL,
      };
    }
  }
}

export const hindsightService = new HindsightService();
