import crypto from 'node:crypto';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import type {
  AiExtractionOutput,
  CaptureItem,
  CaptureStatus,
  CreateCaptureRequest,
  CreateTaskRequest,
  PresignUploadRequest,
  PresignUploadResponse,
  SuggestedTaskItem,
  Task,
  TaskListQuery,
  UpdateProfileRequest,
  UpdateTaskRequest,
  UserProfile,
} from '@momentum/shared';
import type { Express } from 'express';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { createLogger } from '../src/config/logger.js';
import { conflict, serviceUnavailable, unauthorized } from '../src/errors/AppError.js';
import type {
  AuditLogInput,
  CreateLocalUserInput,
  IAuditLogRepository,
  ICaptureRepository,
  ITaskRepository,
  IUserRepository,
  LocalAuthRecord,
  UpsertUserInput,
} from '../src/repositories/types.js';
import type { ExtractionContext, IAiExtractor } from '../src/services/aiExtractor.js';
import { CompositeTokenVerifier, type TokenVerifier, type VerifiedTokenClaims } from '../src/services/firebaseAdmin.js';
import type { IStorageService } from '../src/services/s3Storage.js';

interface TestResponse {
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
}

/**
 * Executes an Express request in-process without binding a TCP socket,
 * exercising the full middleware, validation, routing, and error stack.
 */
async function invokeApp(
  app: Express,
  options: {
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    path: string;
    headers?: Record<string, string>;
    body?: unknown;
  }
): Promise<TestResponse> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    Object.defineProperty(socket, 'remoteAddress', { value: '127.0.0.1' });

    const req = new IncomingMessage(socket);
    req.method = options.method;
    req.url = options.path;

    const payload = options.body !== undefined ? JSON.stringify(options.body) : '';
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(options.headers ?? {})) {
      headers[k.toLowerCase()] = v;
    }
    if (options.body !== undefined) {
      headers['content-type'] = 'application/json';
      headers['content-length'] = String(Buffer.byteLength(payload));
    }
    req.headers = headers;

    const res = new ServerResponse(req);
    const chunks: Buffer[] = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = ((chunk: unknown, ...args: unknown[]) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      return origWrite(chunk as string, ...(args as []));
    }) as typeof res.write;

    res.end = ((chunk?: unknown, ...args: unknown[]) => {
      if (chunk && typeof chunk !== 'function') {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      const result = origEnd(chunk as string, ...(args as []));
      const raw = Buffer.concat(chunks).toString('utf8');
      let parsed: unknown;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        parsed = raw;
      }
      resolve({ status: res.statusCode, body: parsed });
      return result;
    }) as typeof res.end;

    app(req, res, (err?: unknown) => {
      if (err) reject(err);
    });

    process.nextTick(() => {
      if (payload) {
        req.push(payload);
      }
      req.push(null);
    });
  });
}

class InMemoryUserRepo implements IUserRepository {
  private users = new Map<string, UserProfile>();
  private passwordHashes = new Map<string, string>();

  async findByFirebaseUid(firebaseUid: string): Promise<UserProfile | null> {
    for (const user of this.users.values()) {
      if (user.firebaseUid === firebaseUid) return user;
    }
    return null;
  }

  async findById(userId: string): Promise<UserProfile | null> {
    return this.users.get(userId) ?? null;
  }

  async findByEmail(email: string): Promise<UserProfile | null> {
    const normalized = email.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (user.email?.toLowerCase() === normalized) return user;
    }
    return null;
  }

  async createLocalUser(input: CreateLocalUserInput): Promise<UserProfile> {
    const normalizedEmail = input.email.trim().toLowerCase();
    for (const existing of this.users.values()) {
      if (existing.email?.toLowerCase() === normalizedEmail) {
        throw conflict('An account with this email already exists.');
      }
    }
    const now = new Date().toISOString();
    const user: UserProfile = {
      id: crypto.randomUUID(),
      firebaseUid: input.firebaseUid ?? `local:${crypto.randomUUID()}`,
      email: normalizedEmail,
      emailVerified: input.emailVerified ?? false,
      displayName: input.displayName,
      timezone: input.timezone,
      locale: input.locale,
      themePreference: 'system',
      onboardingCompleted: false,
      aiConsentAcceptedAt: null,
      subscriptionTier: 'free',
      notificationPreferences: {
        pushEnabled: true,
        dailyDigestEnabled: true,
        dailyDigestHour: 8,
        quietHoursEnabled: true,
        quietHoursStartHour: 22,
        quietHoursEndHour: 7,
      },
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.id, user);
    this.passwordHashes.set(user.id, input.passwordHash);
    return user;
  }

  async findLocalAuthByEmail(email: string): Promise<LocalAuthRecord | null> {
    const normalizedEmail = email.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (user.email?.toLowerCase() === normalizedEmail) {
        const hash = this.passwordHashes.get(user.id);
        if (hash) return { user, passwordHash: hash };
      }
    }
    return null;
  }

  async setPasswordResetToken(): Promise<boolean> {
    return true;
  }

  async upsertFromFirebase(
    input: UpsertUserInput
  ): Promise<{ user: UserProfile; isNewUser: boolean }> {
    const existing = await this.findByFirebaseUid(input.firebaseUid);
    if (existing) {
      return { user: existing, isNewUser: false };
    }
    const now = new Date().toISOString();
    const user: UserProfile = {
      id: crypto.randomUUID(),
      firebaseUid: input.firebaseUid,
      email: input.email,
      emailVerified: true,
      displayName: input.displayName,
      timezone: input.timezone,
      locale: input.locale,
      themePreference: 'system',
      onboardingCompleted: false,
      aiConsentAcceptedAt: null,
      subscriptionTier: 'free',
      notificationPreferences: {
        pushEnabled: true,
        dailyDigestEnabled: true,
        dailyDigestHour: 8,
        quietHoursEnabled: true,
        quietHoursStartHour: 22,
        quietHoursEndHour: 7,
      },
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.id, user);
    return { user, isNewUser: true };
  }

  async updateProfile(userId: string, patch: UpdateProfileRequest): Promise<UserProfile | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    const updated: UserProfile = {
      ...user,
      ...patch,
      aiConsentAcceptedAt:
        patch.acceptAiConsent && !user.aiConsentAcceptedAt
          ? new Date().toISOString()
          : user.aiConsentAcceptedAt,
      notificationPreferences: {
        ...user.notificationPreferences,
        ...(patch.notificationPreferences ?? {}),
      },
      updatedAt: new Date().toISOString(),
    };
    this.users.set(userId, updated);
    return updated;
  }

  async softDeleteUser(userId: string): Promise<boolean> {
    return this.users.delete(userId);
  }
}

class InMemoryTaskRepo implements ITaskRepository {
  private tasks = new Map<string, Task>();

  async listByOwner(
    ownerId: string,
    query: TaskListQuery
  ): Promise<{ tasks: Task[]; total: number }> {
    const filtered = Array.from(this.tasks.values()).filter(
      (task) => task.ownerId === ownerId && (!query.status || task.status === query.status)
    );
    return {
      tasks: filtered.slice(0, query.limit),
      total: filtered.length,
    };
  }

  async create(ownerId: string, input: CreateTaskRequest): Promise<Task> {
    const now = new Date().toISOString();
    const task: Task = {
      id: crypto.randomUUID(),
      ownerId,
      spaceId: null,
      title: input.title,
      notes: input.notes ?? null,
      status: input.status,
      priority: input.priority,
      category: input.category ?? null,
      dueAt: input.dueAt ?? null,
      reminderAt: input.reminderAt ?? null,
      completedAt: input.status === 'completed' ? now : null,
      sourceType: input.sourceType,
      aiConfirmed: input.aiConfirmed,
      syncVersion: 1,
      clientUpdatedAt: input.clientUpdatedAt ?? now,
      createdAt: now,
      updatedAt: now,
    };
    this.tasks.set(task.id, task);
    return task;
  }

  async findByIdForOwner(taskId: string, ownerId: string): Promise<Task | null> {
    const task = this.tasks.get(taskId);
    if (!task || task.ownerId !== ownerId) return null;
    return task;
  }

  async updateForOwner(
    taskId: string,
    ownerId: string,
    patch: UpdateTaskRequest
  ): Promise<Task | null> {
    const task = this.tasks.get(taskId);
    if (!task || task.ownerId !== ownerId) return null;

    if (patch.baseSyncVersion !== undefined && patch.baseSyncVersion < task.syncVersion) {
      throw conflict('Task has a newer server version', { serverTask: task });
    }

    const now = new Date().toISOString();
    const nextStatus = patch.status ?? task.status;
    const updated: Task = {
      ...task,
      title: patch.title ?? task.title,
      notes: patch.notes !== undefined ? patch.notes : task.notes,
      status: nextStatus,
      priority: patch.priority ?? task.priority,
      category: patch.category !== undefined ? patch.category : task.category,
      dueAt: patch.dueAt !== undefined ? patch.dueAt : task.dueAt,
      reminderAt: patch.reminderAt !== undefined ? patch.reminderAt : task.reminderAt,
      completedAt: nextStatus === 'completed' ? now : null,
      syncVersion: task.syncVersion + 1,
      clientUpdatedAt: patch.clientUpdatedAt ?? now,
      updatedAt: now,
    };
    this.tasks.set(taskId, updated);
    return updated;
  }

  async softDeleteForOwner(taskId: string, ownerId: string): Promise<boolean> {
    const task = this.tasks.get(taskId);
    if (!task || task.ownerId !== ownerId) return false;
    return this.tasks.delete(taskId);
  }
}

class InMemoryAuditRepo implements IAuditLogRepository {
  public readonly entries: AuditLogInput[] = [];
  async record(entry: AuditLogInput): Promise<void> {
    this.entries.push(entry);
  }
}

class InMemoryCaptureRepo implements ICaptureRepository {
  private captures = new Map<string, CaptureItem>();

  async create(ownerId: string, input: CreateCaptureRequest): Promise<CaptureItem> {
    const now = new Date().toISOString();
    const item: CaptureItem = {
      id: crypto.randomUUID(),
      ownerId,
      sourceType: input.sourceType,
      status: input.sourceType === 'text' ? 'extracting' : 'uploaded',
      rawText: input.rawText ?? null,
      objectKey: input.objectKey ?? null,
      mimeType: input.mimeType ?? null,
      fileName: input.fileName ?? null,
      summary: null,
      suggestions: [],
      errorMessage: null,
      confirmedTaskIds: [],
      createdAt: now,
      updatedAt: now,
    };
    this.captures.set(item.id, item);
    return item;
  }

  async listByOwner(ownerId: string): Promise<{ captures: CaptureItem[]; total: number }> {
    const items = Array.from(this.captures.values()).filter((c) => c.ownerId === ownerId);
    return { captures: items, total: items.length };
  }

  async findByIdForOwner(captureId: string, ownerId: string): Promise<CaptureItem | null> {
    const item = this.captures.get(captureId);
    return item && item.ownerId === ownerId ? item : null;
  }

  async saveExtractionResult(
    captureId: string,
    ownerId: string,
    result: {
      status: CaptureStatus;
      summary?: string | null;
      suggestions?: SuggestedTaskItem[];
      errorMessage?: string | null;
    }
  ): Promise<CaptureItem | null> {
    const item = await this.findByIdForOwner(captureId, ownerId);
    if (!item) return null;
    const updated: CaptureItem = {
      ...item,
      status: result.status,
      summary: result.summary !== undefined ? result.summary : item.summary,
      suggestions: result.suggestions !== undefined ? result.suggestions : item.suggestions,
      errorMessage: result.errorMessage !== undefined ? result.errorMessage : item.errorMessage,
      updatedAt: new Date().toISOString(),
    };
    this.captures.set(captureId, updated);
    return updated;
  }

  async markConfirmed(
    captureId: string,
    ownerId: string,
    createdTaskIds: string[]
  ): Promise<CaptureItem | null> {
    const item = await this.findByIdForOwner(captureId, ownerId);
    if (!item) return null;
    const updated: CaptureItem = {
      ...item,
      status: 'confirmed',
      confirmedTaskIds: createdTaskIds,
      updatedAt: new Date().toISOString(),
    };
    this.captures.set(captureId, updated);
    return updated;
  }

  async markDiscarded(captureId: string, ownerId: string): Promise<CaptureItem | null> {
    const item = await this.findByIdForOwner(captureId, ownerId);
    if (!item) return null;
    const updated: CaptureItem = {
      ...item,
      status: 'discarded',
      updatedAt: new Date().toISOString(),
    };
    this.captures.set(captureId, updated);
    return updated;
  }
}

class StubStorageService implements IStorageService {
  isConfigured(): boolean {
    return false;
  }
  async createPresignedUpload(_ownerId: string, _input: PresignUploadRequest): Promise<PresignUploadResponse> {
    throw serviceUnavailable('S3 unconfigured');
  }
  async createPresignedDownload(): Promise<string> {
    throw serviceUnavailable('S3 unconfigured');
  }
  async getObjectBytes(): Promise<Buffer> {
    throw serviceUnavailable('S3 unconfigured');
  }
}

class StubAiExtractor implements IAiExtractor {
  isConfigured(): boolean {
    return false;
  }
  async extract(_ctx: ExtractionContext): Promise<AiExtractionOutput> {
    throw serviceUnavailable('Gemini unconfigured');
  }
}

class FakeTokenVerifier implements TokenVerifier {
  public configured = true;
  private tokens = new Map<string, VerifiedTokenClaims>([
    [
      'token-user-a',
      { uid: 'firebase-uid-a', email: 'alice@example.com', emailVerified: true, name: 'Alice' },
    ],
    [
      'token-user-b',
      { uid: 'firebase-uid-b', email: 'bob@example.com', emailVerified: true, name: 'Bob' },
    ],
  ]);

  isConfigured(): boolean {
    return this.configured;
  }

  async verifyIdToken(idToken: string): Promise<VerifiedTokenClaims> {
    if (!this.configured) {
      throw serviceUnavailable('Firebase auth unconfigured');
    }
    const claims = this.tokens.get(idToken);
    if (!claims) {
      throw unauthorized('Invalid token');
    }
    return claims;
  }
}

describe('MOMENTUM Backend API integration', () => {
  let userRepo: InMemoryUserRepo;
  let taskRepo: InMemoryTaskRepo;
  let auditRepo: InMemoryAuditRepo;
  let tokenVerifier: FakeTokenVerifier;
  let dbState: 'connected' | 'disconnected' = 'connected';
  let app: Express;

  beforeEach(() => {
    userRepo = new InMemoryUserRepo();
    taskRepo = new InMemoryTaskRepo();
    auditRepo = new InMemoryAuditRepo();
    tokenVerifier = new FakeTokenVerifier();
    dbState = 'connected';

    app = createApp({
      env: loadEnv({ NODE_ENV: 'test', LOG_LEVEL: 'silent' }),
      logger: createLogger('silent'),
      tokenVerifier: new CompositeTokenVerifier(
        tokenVerifier,
        loadEnv({ NODE_ENV: 'test', LOG_LEVEL: 'silent' }).jwtSecret
      ),
      isFirebaseConfigured: tokenVerifier.isConfigured(),
      userRepo,
      taskRepo,
      captureRepo: new InMemoryCaptureRepo(),
      auditRepo,
      aiExtractor: new StubAiExtractor(),
      storageService: new StubStorageService(),
      getDatabaseStatus: () => dbState,
    });
  });

  it('reports liveness and readiness status accurately', async () => {
    const live = await invokeApp(app, { method: 'GET', path: '/api/v1/health' });
    expect(live.status).toBe(200);
    expect(live.body.status).toBe('ok');

    const ready = await invokeApp(app, { method: 'GET', path: '/api/v1/health/ready' });
    expect(ready.status).toBe(200);
    expect(ready.body.checks).toEqual({
      database: 'connected',
      firebaseAuth: 'configured',
      authMode: 'hybrid',
      aiExtractor: 'unconfigured',
      objectStorage: 'unconfigured',
    });

    dbState = 'disconnected';
    const degraded = await invokeApp(app, { method: 'GET', path: '/api/v1/health/ready' });
    expect(degraded.status).toBe(503);
    expect(degraded.body.status).toBe('degraded');
  });

  it('supports MongoDB local registration, login, and JWT-authenticated dashboard access', async () => {
    const reg = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/register',
      body: {
        displayName: 'Eswaran',
        email: 'eswaran@example.com',
        password: 'Password1',
        timezone: 'Asia/Kolkata',
      },
    });
    expect(reg.status).toBe(201);
    expect(reg.body.accessToken).toBeTruthy();
    expect(reg.body.user.displayName).toBe('Eswaran');

    const badLogin = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/login',
      body: {
        email: 'eswaran@example.com',
        password: 'WrongPassword1',
      },
    });
    expect(badLogin.status).toBe(401);

    const login = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/login',
      body: {
        email: 'eswaran@example.com',
        password: 'Password1',
      },
    });
    expect(login.status).toBe(200);
    const token = login.body.accessToken as string;

    const dash = await invokeApp(app, {
      method: 'GET',
      path: '/api/v1/dashboard',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(dash.status).toBe(200);
    expect(dash.body.user.email).toBe('eswaran@example.com');
  });

  it('rejects unauthenticated requests and bootstraps user session from Firebase token', async () => {
    const unauth = await invokeApp(app, { method: 'GET', path: '/api/v1/me' });
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe('UNAUTHORIZED');

    const first = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/session',
      headers: { Authorization: 'Bearer token-user-a' },
      body: { timezone: 'America/New_York', locale: 'en-US' },
    });

    expect(first.status).toBe(201);
    expect(first.body.isNewUser).toBe(true);
    expect(first.body.user.displayName).toBe('Alice');
    expect(first.body.user.timezone).toBe('America/New_York');

    const second = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/session',
      headers: { Authorization: 'Bearer token-user-a' },
      body: {},
    });

    expect(second.status).toBe(200);
    expect(second.body.isNewUser).toBe(false);
    expect(auditRepo.entries).toHaveLength(2);
  });

  it('enforces task ownership, dashboard summaries, and syncVersion conflict handling', async () => {
    await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/session',
      headers: { Authorization: 'Bearer token-user-a' },
      body: { timezone: 'UTC' },
    });

    await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/session',
      headers: { Authorization: 'Bearer token-user-b' },
      body: { timezone: 'UTC' },
    });

    const created = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/tasks',
      headers: { Authorization: 'Bearer token-user-a' },
      body: {
        title: 'Finalize Q4 tax receipt scan',
        priority: 'high',
        status: 'scheduled',
      },
    });

    expect(created.status).toBe(201);
    const taskId = created.body.task.id as string;
    expect(created.body.task.syncVersion).toBe(1);

    const crossUserPatch = await invokeApp(app, {
      method: 'PATCH',
      path: `/api/v1/tasks/${taskId}`,
      headers: { Authorization: 'Bearer token-user-b' },
      body: { status: 'completed' },
    });
    expect(crossUserPatch.status).toBe(404);

    const dashboard = await invokeApp(app, {
      method: 'GET',
      path: '/api/v1/dashboard',
      headers: { Authorization: 'Bearer token-user-a' },
    });
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.summary.todayCount).toBe(1);
    expect(dashboard.body.focusTasks).toHaveLength(1);

    const completed = await invokeApp(app, {
      method: 'PATCH',
      path: `/api/v1/tasks/${taskId}`,
      headers: { Authorization: 'Bearer token-user-a' },
      body: { status: 'completed', baseSyncVersion: 1 },
    });
    expect(completed.status).toBe(200);
    expect(completed.body.task.syncVersion).toBe(2);

    const stale = await invokeApp(app, {
      method: 'PATCH',
      path: `/api/v1/tasks/${taskId}`,
      headers: { Authorization: 'Bearer token-user-a' },
      body: { title: 'Stale edit', baseSyncVersion: 1 },
    });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('CONFLICT');
  });

  it('supports profile update and account deletion', async () => {
    await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/session',
      headers: { Authorization: 'Bearer token-user-a' },
      body: {},
    });

    const updated = await invokeApp(app, {
      method: 'PATCH',
      path: '/api/v1/me',
      headers: { Authorization: 'Bearer token-user-a' },
      body: { onboardingCompleted: true, themePreference: 'dark' },
    });

    expect(updated.status).toBe(200);
    expect(updated.body.user.onboardingCompleted).toBe(true);
    expect(updated.body.user.themePreference).toBe('dark');

    const deleted = await invokeApp(app, {
      method: 'DELETE',
      path: '/api/v1/me',
      headers: { Authorization: 'Bearer token-user-a' },
    });
    expect(deleted.status).toBe(200);
    expect(deleted.body.deleted).toBe(true);

    const afterDelete = await invokeApp(app, {
      method: 'GET',
      path: '/api/v1/me',
      headers: { Authorization: 'Bearer token-user-a' },
    });
    expect(afterDelete.status).toBe(401);
  });
});
