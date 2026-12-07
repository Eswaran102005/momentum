import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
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
  UserProfile,
} from '@momentum/shared';
import type { Express } from 'express';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { createLogger } from '../src/config/logger.js';
import { conflict, serviceUnavailable } from '../src/errors/AppError.js';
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
import {
  mapGeminiError,
  validateAndNormalizeAiOutput,
  type ExtractionContext,
  type IAiExtractor,
} from '../src/services/aiExtractor.js';
import { CompositeTokenVerifier, type TokenVerifier } from '../src/services/firebaseAdmin.js';
import {
  LocalDiskStorageService,
  validateUploadedFileContent,
  type IStorageService,
} from '../src/services/s3Storage.js';

interface TestResponse {
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
}

async function invokeApp(
  app: Express,
  options: {
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    path: string;
    headers?: Record<string, string>;
    body?: unknown;
    rawBody?: Buffer;
  }
): Promise<TestResponse> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    Object.defineProperty(socket, 'remoteAddress', { value: '127.0.0.1' });

    const req = new IncomingMessage(socket);
    req.method = options.method;
    req.url = options.path;

    const payload: string | Buffer =
      options.rawBody !== undefined
        ? options.rawBody
        : options.body !== undefined
          ? JSON.stringify(options.body)
          : '';
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(options.headers ?? {})) {
      headers[k.toLowerCase()] = v;
    }
    if (options.rawBody !== undefined) {
      headers['content-type'] = headers['content-type'] ?? 'application/octet-stream';
      headers['content-length'] = String(options.rawBody.length);
    } else if (options.body !== undefined) {
      headers['content-type'] = 'application/json';
      headers['content-length'] = String(Buffer.byteLength(payload));
    }
    req.headers = headers;

    const res = new ServerResponse(req);
    const chunks: Buffer[] = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = ((chunk: unknown, ...args: unknown[]) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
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
      if (typeof payload === 'string' ? payload.length > 0 : payload.length > 0) {
        req.push(payload);
      }
      req.push(null);
    });
  });
}

class MemoryUserRepo implements IUserRepository {
  private users = new Map<string, UserProfile>();
  private hashes = new Map<string, string>();

  async findByFirebaseUid(uid: string): Promise<UserProfile | null> {
    for (const u of this.users.values()) {
      if (u.firebaseUid === uid) return u;
    }
    return null;
  }
  async findById(id: string): Promise<UserProfile | null> {
    return this.users.get(id) ?? null;
  }
  async findByEmail(email: string): Promise<UserProfile | null> {
    const normalized = email.trim().toLowerCase();
    for (const u of this.users.values()) {
      if (u.email?.toLowerCase() === normalized) return u;
    }
    return null;
  }
  async upsertFromFirebase(input: UpsertUserInput) {
    const existing = await this.findByFirebaseUid(input.firebaseUid);
    if (existing) return { user: existing, isNewUser: false };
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
  async createLocalUser(input: CreateLocalUserInput): Promise<UserProfile> {
    const now = new Date().toISOString();
    const user: UserProfile = {
      id: crypto.randomUUID(),
      firebaseUid: input.firebaseUid ?? `local:${crypto.randomUUID()}`,
      email: input.email.toLowerCase(),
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
    this.hashes.set(user.id, input.passwordHash);
    return user;
  }
  async findLocalAuthByEmail(email: string): Promise<LocalAuthRecord | null> {
    for (const u of this.users.values()) {
      if (u.email === email.toLowerCase()) {
        const hash = this.hashes.get(u.id);
        if (hash) return { user: u, passwordHash: hash };
      }
    }
    return null;
  }
  async setPasswordResetToken(): Promise<boolean> {
    return true;
  }
  async updateProfile(id: string, patch: UpdateProfileRequest): Promise<UserProfile | null> {
    const user = this.users.get(id);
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
    this.users.set(id, updated);
    return updated;
  }
  async softDeleteUser(id: string): Promise<boolean> {
    return this.users.delete(id);
  }
}

class MemoryTaskRepo implements ITaskRepository {
  public tasks = new Map<string, Task>();
  async listByOwner(ownerId: string, query: TaskListQuery) {
    const list = Array.from(this.tasks.values()).filter(
      (t) => t.ownerId === ownerId && (!query.status || t.status === query.status)
    );
    return { tasks: list.slice(0, query.limit), total: list.length };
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
      completedAt: null,
      sourceType: input.sourceType,
      aiConfirmed: input.aiConfirmed,
      syncVersion: 1,
      clientUpdatedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    this.tasks.set(task.id, task);
    return task;
  }
  async findByIdForOwner(id: string, ownerId: string) {
    const t = this.tasks.get(id);
    return t && t.ownerId === ownerId ? t : null;
  }
  async updateForOwner() {
    return null;
  }
  async softDeleteForOwner() {
    return true;
  }
}

class MemoryCaptureRepo implements ICaptureRepository {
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
  async listByOwner(ownerId: string) {
    const items = Array.from(this.captures.values()).filter((c) => c.ownerId === ownerId);
    return { captures: items, total: items.length };
  }
  async findByIdForOwner(id: string, ownerId: string) {
    const c = this.captures.get(id);
    return c && c.ownerId === ownerId ? c : null;
  }
  async saveExtractionResult(
    id: string,
    ownerId: string,
    result: { status: CaptureStatus; summary?: string | null; suggestions?: SuggestedTaskItem[]; errorMessage?: string | null }
  ) {
    const c = await this.findByIdForOwner(id, ownerId);
    if (!c) return null;
    const updated: CaptureItem = {
      ...c,
      status: result.status,
      summary: result.summary !== undefined ? result.summary : c.summary,
      suggestions: result.suggestions !== undefined ? result.suggestions : c.suggestions,
      errorMessage: result.errorMessage !== undefined ? result.errorMessage : c.errorMessage,
      updatedAt: new Date().toISOString(),
    };
    this.captures.set(id, updated);
    return updated;
  }
  async markConfirmed(id: string, ownerId: string, createdTaskIds: string[]) {
    const c = await this.findByIdForOwner(id, ownerId);
    if (!c) return null;
    const updated: CaptureItem = {
      ...c,
      status: 'confirmed',
      confirmedTaskIds: createdTaskIds,
      updatedAt: new Date().toISOString(),
    };
    this.captures.set(id, updated);
    return updated;
  }
  async markDiscarded(id: string, ownerId: string) {
    const c = await this.findByIdForOwner(id, ownerId);
    if (!c) return null;
    const updated: CaptureItem = { ...c, status: 'discarded', updatedAt: new Date().toISOString() };
    this.captures.set(id, updated);
    return updated;
  }
}

class MemoryAuditRepo implements IAuditLogRepository {
  public entries: AuditLogInput[] = [];
  async record(entry: AuditLogInput): Promise<void> {
    this.entries.push(entry);
  }
}

class FakeStorageService implements IStorageService {
  public configured = true;
  isConfigured() {
    return this.configured;
  }
  async createPresignedUpload(ownerId: string, input: PresignUploadRequest): Promise<PresignUploadResponse> {
    if (!this.configured) throw serviceUnavailable('S3 not configured');
    return {
      uploadUrl: `https://s3.example.com/presigned/${ownerId}/${input.fileName}`,
      objectKey: `captures/${ownerId}/test-${input.fileName}`,
      expiresInSeconds: 300,
      requiredHeaders: { 'Content-Type': input.mimeType },
    };
  }
  async createPresignedDownload(key: string) {
    return `https://s3.example.com/download/${key}`;
  }
  async getObjectBytes() {
    return Buffer.from('sample');
  }
}

class FakeAiExtractor implements IAiExtractor {
  public configured = true;
  isConfigured() {
    return this.configured;
  }
  async extract(ctx: ExtractionContext): Promise<AiExtractionOutput> {
    if (!this.configured) throw serviceUnavailable('Gemini not configured');
    return validateAndNormalizeAiOutput({
      summary: `Extracted from ${ctx.sourceType}`,
      suggestions: [
        {
          title: 'Pay electricity bill before 5 PM',
          notes: 'Extracted from note',
          priority: 'high',
          category: 'Finance',
          dueAt: '2026-12-04T12:00:00.000Z',
          reminderAt: null,
          confidence: 0.92,
        },
      ],
    });
  }
}

class DisabledFirebaseVerifier implements TokenVerifier {
  isConfigured() {
    return false;
  }
  async verifyIdToken() {
    throw conflict('unused');
  }
}

describe('Smart Capture, S3 Uploads & Human-in-the-Loop AI Confirmation', () => {
  let app: Express;
  let taskRepo: MemoryTaskRepo;
  let storageService: FakeStorageService;
  let aiExtractor: FakeAiExtractor;
  let token: string;

  beforeEach(async () => {
    const env = loadEnv({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
    taskRepo = new MemoryTaskRepo();
    storageService = new FakeStorageService();
    aiExtractor = new FakeAiExtractor();

    app = createApp({
      env,
      logger: createLogger('silent'),
      tokenVerifier: new CompositeTokenVerifier(new DisabledFirebaseVerifier(), env.jwtSecret),
      isFirebaseConfigured: false,
      userRepo: new MemoryUserRepo(),
      taskRepo,
      captureRepo: new MemoryCaptureRepo(),
      auditRepo: new MemoryAuditRepo(),
      aiExtractor,
      storageService,
      getDatabaseStatus: () => 'connected',
    });

    const reg = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/register',
      body: {
        displayName: 'Alex',
        email: 'alex@example.com',
        password: 'Password1',
      },
    });
    token = reg.body.accessToken as string;
  });

  it('requires explicit AI consent before extracting captures', async () => {
    const blocked = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/captures',
      headers: { Authorization: `Bearer ${token}` },
      body: {
        sourceType: 'text',
        rawText: 'Pay electricity bill tomorrow',
      },
    });
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('AI_CONSENT_REQUIRED');

    const consented = await invokeApp(app, {
      method: 'PATCH',
      path: '/api/v1/me',
      headers: { Authorization: `Bearer ${token}` },
      body: { acceptAiConsent: true },
    });
    expect(consented.status).toBe(200);
    expect(consented.body.user.aiConsentAcceptedAt).toBeTruthy();
  });

  it('extracts structured suggestions without auto-saving tasks until user confirms', async () => {
    await invokeApp(app, {
      method: 'PATCH',
      path: '/api/v1/me',
      headers: { Authorization: `Bearer ${token}` },
      body: { acceptAiConsent: true },
    });

    const created = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/captures',
      headers: { Authorization: `Bearer ${token}` },
      body: {
        sourceType: 'text',
        rawText: 'Pay electricity bill before 5 PM tomorrow',
      },
    });

    expect(created.status).toBe(201);
    expect(created.body.capture.status).toBe('pending_review');
    expect(created.body.capture.suggestions).toHaveLength(1);
    expect(taskRepo.tasks.size).toBe(0); // Nothing saved until confirmed!

    const captureId = created.body.capture.id as string;
    const confirmed = await invokeApp(app, {
      method: 'POST',
      path: `/api/v1/captures/${captureId}/confirm`,
      headers: { Authorization: `Bearer ${token}` },
      body: {
        approvedSuggestions: [
          {
            title: 'Pay electricity bill before 5 PM',
            priority: 'high',
            category: 'Finance',
            status: 'scheduled',
          },
        ],
      },
    });

    expect(confirmed.status).toBe(200);
    expect(confirmed.body.capture.status).toBe('confirmed');
    expect(confirmed.body.createdTasks).toHaveLength(1);
    expect(confirmed.body.createdTasks[0].aiConfirmed).toBe(true);
    expect(taskRepo.tasks.size).toBe(1);

    // Prevent duplicate confirmation
    const duplicate = await invokeApp(app, {
      method: 'POST',
      path: `/api/v1/captures/${captureId}/confirm`,
      headers: { Authorization: `Bearer ${token}` },
      body: {
        approvedSuggestions: [{ title: 'Duplicate', priority: 'low', status: 'inbox' }],
      },
    });
    expect(duplicate.status).toBe(409);
  });

  it('generates user-scoped S3 presigned URLs and enforces objectKey ownership', async () => {
    await invokeApp(app, {
      method: 'PATCH',
      path: '/api/v1/me',
      headers: { Authorization: `Bearer ${token}` },
      body: { acceptAiConsent: true },
    });

    const presign = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/uploads/presign',
      headers: { Authorization: `Bearer ${token}` },
      body: {
        fileName: 'receipt.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 20480,
        sourceType: 'pdf',
      },
    });
    expect(presign.status).toBe(200);
    expect(presign.body.objectKey).toContain('captures/');

    // Reject spoofed objectKey from another user
    const spoofed = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/captures',
      headers: { Authorization: `Bearer ${token}` },
      body: {
        sourceType: 'pdf',
        objectKey: 'captures/someone-else/secret.pdf',
        mimeType: 'application/pdf',
      },
    });
    expect(spoofed.status).toBe(403);
    expect(spoofed.body.error.code).toBe('FORBIDDEN');
  });

  it('normalizes and validates Gemini extraction output safely', () => {
    const normalized = validateAndNormalizeAiOutput({
      summary: 'Weekly errands',
      suggestions: [
        {
          title: 'Buy groceries',
          priority: 'medium',
          dueAt: 'not-a-valid-date',
          confidence: 1.5,
        },
      ],
    });
    expect(normalized.suggestions[0]?.dueAt).toBeNull();
    expect(normalized.suggestions[0]?.confidence).toBe(1);

    expect(() => validateAndNormalizeAiOutput({ summary: 'bad', suggestions: [{ title: '' }] })).toThrow();
  });

  it('supports LocalDiskStorageService signed uploads and reads without S3', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'momentum-uploads-'));
    try {
      const localStorage = new LocalDiskStorageService(tmpDir, 'test-signing-secret');
      const env = loadEnv({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
      const localApp = createApp({
        env,
        logger: createLogger('silent'),
        tokenVerifier: new CompositeTokenVerifier(new DisabledFirebaseVerifier(), env.jwtSecret),
        isFirebaseConfigured: false,
        userRepo: new MemoryUserRepo(),
        taskRepo: new MemoryTaskRepo(),
        captureRepo: new MemoryCaptureRepo(),
        auditRepo: new MemoryAuditRepo(),
        aiExtractor,
        storageService: localStorage,
        getDatabaseStatus: () => 'connected',
      });

      const reg = await invokeApp(localApp, {
        method: 'POST',
        path: '/api/v1/auth/register',
        body: { displayName: 'Local', email: 'local@example.com', password: 'Password1' },
      });
      const localToken = reg.body.accessToken as string;

      const presign = await invokeApp(localApp, {
        method: 'POST',
        path: '/api/v1/uploads/presign',
        headers: { Authorization: `Bearer ${localToken}` },
        body: {
          fileName: 'memo.m4a',
          mimeType: 'audio/m4a',
          sizeBytes: 12,
          sourceType: 'voice',
        },
      });
      expect(presign.status).toBe(200);
      expect(presign.body.uploadUrl).toContain('/api/v1/uploads/direct?');

      const parsedUrl = new URL(presign.body.uploadUrl as string);
      await localStorage.verifySignedRequest({
        method: 'PUT',
        objectKey: parsedUrl.searchParams.get('key') ?? '',
        expires: Number(parsedUrl.searchParams.get('expires') ?? '0'),
        mimeType: parsedUrl.searchParams.get('mime') ?? '',
        signature: parsedUrl.searchParams.get('sig') ?? '',
      });

      await localStorage.saveUploadedBytes(presign.body.objectKey as string, Buffer.from('hello-audio'));
      const readBack = await localStorage.getObjectBytes(presign.body.objectKey as string);
      expect(readBack.toString('utf8')).toBe('hello-audio');

      expect(() =>
        localStorage.verifySignedRequest({
          method: 'PUT',
          objectKey: '../escape',
          expires: Math.floor(Date.now() / 1000) + 60,
          mimeType: 'audio/m4a',
          signature: 'bad-sig',
        })
      ).toThrow();
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('rejects corrupt "File not found" direct image uploads and accepts valid JPEG bytes', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'momentum-direct-upload-'));
    try {
      const localStorage = new LocalDiskStorageService(tmpDir, 'test-signing-secret');
      const env = loadEnv({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
      const localApp = createApp({
        env,
        logger: createLogger('silent'),
        tokenVerifier: new CompositeTokenVerifier(new DisabledFirebaseVerifier(), env.jwtSecret),
        isFirebaseConfigured: false,
        userRepo: new MemoryUserRepo(),
        taskRepo: new MemoryTaskRepo(),
        captureRepo: new MemoryCaptureRepo(),
        auditRepo: new MemoryAuditRepo(),
        aiExtractor,
        storageService: localStorage,
        getDatabaseStatus: () => 'connected',
      });

      const reg = await invokeApp(localApp, {
        method: 'POST',
        path: '/api/v1/auth/register',
        body: { displayName: 'Uploader', email: 'uploader@example.com', password: 'Password1' },
      });
      const localToken = reg.body.accessToken as string;

      const presign = await invokeApp(localApp, {
        method: 'POST',
        path: '/api/v1/uploads/presign',
        headers: { Authorization: `Bearer ${localToken}` },
        body: {
          fileName: 'photo.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 1200,
          sourceType: 'image',
        },
      });
      expect(presign.status).toBe(200);
      const parsedUrl = new URL(presign.body.uploadUrl as string);
      const directPath = `${parsedUrl.pathname}${parsedUrl.search}`;

      const corruptPut = await invokeApp(localApp, {
        method: 'PUT',
        path: directPath,
        headers: { 'Content-Type': 'image/jpeg' },
        rawBody: Buffer.from('File not found', 'utf8'),
      });
      expect(corruptPut.status).toBe(400);
      expect(corruptPut.body.error.code).toBe('VALIDATION_ERROR');

      const validJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
      const validPut = await invokeApp(localApp, {
        method: 'PUT',
        path: directPath,
        headers: { 'Content-Type': 'image/jpeg' },
        rawBody: validJpeg,
      });
      expect(validPut.status).toBe(200);
      expect(validPut.body.uploaded).toBe(true);

      expect(() =>
        validateUploadedFileContent(Buffer.from('not-a-pdf'), 'application/pdf')
      ).toThrow();
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('maps Gemini upstream errors to structured AppError responses', () => {
    const invalidArg = mapGeminiError({
      status: 400,
      message: 'INVALID_ARGUMENT: Unable to process input image',
    });
    expect(invalidArg.statusCode).toBe(400);
    expect(invalidArg.code).toBe('VALIDATION_ERROR');

    const rateLimited = mapGeminiError({
      status: 429,
      message: 'RESOURCE_EXHAUSTED',
    });
    expect(rateLimited.statusCode).toBe(429);
    expect(rateLimited.code).toBe('RATE_LIMITED');

    const genericUpstream = mapGeminiError(new Error('socket hang up'));
    expect(genericUpstream.statusCode).toBe(502);
    expect(genericUpstream.message).toContain('AI extraction failed upstream');
  });
});

