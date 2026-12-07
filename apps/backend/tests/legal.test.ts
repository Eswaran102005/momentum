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
import { CompositeTokenVerifier, type TokenVerifier } from '../src/services/firebaseAdmin.js';
import { hashPassword } from '../src/services/passwordAuth.js';
import type { IStorageService } from '../src/services/s3Storage.js';

interface HtmlResponse {
  status: number;
  body: string;
}

async function invokeHtml(
  app: Express,
  options: { method: 'GET' | 'POST'; path: string; formBody?: string }
): Promise<HtmlResponse> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    Object.defineProperty(socket, 'remoteAddress', { value: '127.0.0.1' });
    const req = new IncomingMessage(socket);
    req.method = options.method;
    req.url = options.path;
    const payload = options.formBody ?? '';
    const headers: Record<string, string> = {};
    if (options.formBody !== undefined) {
      headers['content-type'] = 'application/x-www-form-urlencoded';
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
      resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') });
      return result;
    }) as typeof res.end;

    app(req, res, (err?: unknown) => {
      if (err) reject(err);
    });
    process.nextTick(() => {
      if (payload) req.push(payload);
      req.push(null);
    });
  });
}

class MemoryUserRepo implements IUserRepository {
  public users = new Map<string, UserProfile>();
  public hashes = new Map<string, string>();

  async findByFirebaseUid(uid: string): Promise<UserProfile | null> {
    for (const u of this.users.values()) if (u.firebaseUid === uid) return u;
    return null;
  }
  async findById(id: string): Promise<UserProfile | null> {
    return this.users.get(id) ?? null;
  }
  async findByEmail(email: string): Promise<UserProfile | null> {
    const normalized = email.trim().toLowerCase();
    for (const u of this.users.values()) if (u.email === normalized) return u;
    return null;
  }
  async upsertFromFirebase(_input: UpsertUserInput) {
    throw new Error('unused');
  }
  async createLocalUser(input: CreateLocalUserInput): Promise<UserProfile> {
    const normalized = input.email.trim().toLowerCase();
    if (await this.findByEmail(normalized)) throw conflict('exists');
    const now = new Date().toISOString();
    const user: UserProfile = {
      id: crypto.randomUUID(),
      firebaseUid: input.firebaseUid ?? `local:${crypto.randomUUID()}`,
      email: normalized,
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
    const user = await this.findByEmail(email);
    if (!user) return null;
    const hash = this.hashes.get(user.id);
    return hash ? { user, passwordHash: hash } : null;
  }
  async setPasswordResetToken(): Promise<boolean> {
    return true;
  }
  async updateProfile(): Promise<UserProfile | null> {
    return null;
  }
  async softDeleteUser(id: string): Promise<boolean> {
    this.hashes.delete(id);
    return this.users.delete(id);
  }
}

class MemoryTaskRepo implements ITaskRepository {
  async listByOwner(_o: string, _q: TaskListQuery): Promise<{ tasks: Task[]; total: number }> {
    return { tasks: [], total: 0 };
  }
  async create(_o: string, _i: CreateTaskRequest): Promise<Task> {
    throw new Error('unused');
  }
  async findByIdForOwner(): Promise<Task | null> {
    return null;
  }
  async updateForOwner(_id: string, _o: string, _p: UpdateTaskRequest): Promise<Task | null> {
    return null;
  }
  async softDeleteForOwner(): Promise<boolean> {
    return false;
  }
}

class MemoryCaptureRepo implements ICaptureRepository {
  async create(_o: string, _i: CreateCaptureRequest): Promise<CaptureItem> {
    throw new Error('unused');
  }
  async listByOwner(): Promise<{ captures: CaptureItem[]; total: number }> {
    return { captures: [], total: 0 };
  }
  async findByIdForOwner(): Promise<CaptureItem | null> {
    return null;
  }
  async saveExtractionResult(
    _id: string,
    _o: string,
    _r: { status: CaptureStatus; summary?: string | null; suggestions?: SuggestedTaskItem[] }
  ): Promise<CaptureItem | null> {
    return null;
  }
  async markConfirmed(): Promise<CaptureItem | null> {
    return null;
  }
  async markDiscarded(): Promise<CaptureItem | null> {
    return null;
  }
}

class MemoryAuditRepo implements IAuditLogRepository {
  async record(_entry: AuditLogInput): Promise<void> {}
}

class DisabledVerifier implements TokenVerifier {
  isConfigured(): boolean {
    return false;
  }
  async verifyIdToken(): Promise<never> {
    throw unauthorized();
  }
}

const noopAi: IAiExtractor = {
  isConfigured: () => false,
  extract: async (_ctx: ExtractionContext): Promise<AiExtractionOutput> => {
    throw serviceUnavailable('unconfigured');
  },
};

const noopStorage: IStorageService = {
  isConfigured: () => false,
  createPresignedUpload: async (_o: string, _i: PresignUploadRequest): Promise<PresignUploadResponse> => {
    throw serviceUnavailable('unconfigured');
  },
  createPresignedDownload: async () => {
    throw serviceUnavailable('unconfigured');
  },
  getObjectBytes: async () => Buffer.alloc(0),
};

describe('Public Play Store legal & account deletion pages', () => {
  let userRepo: MemoryUserRepo;
  let app: Express;

  beforeEach(() => {
    userRepo = new MemoryUserRepo();
    const env = loadEnv({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
    app = createApp({
      env,
      logger: createLogger('silent'),
      tokenVerifier: new CompositeTokenVerifier(new DisabledVerifier(), env.jwtSecret),
      isFirebaseConfigured: false,
      userRepo,
      taskRepo: new MemoryTaskRepo(),
      captureRepo: new MemoryCaptureRepo(),
      auditRepo: new MemoryAuditRepo(),
      aiExtractor: noopAi,
      storageService: noopStorage,
      getDatabaseStatus: () => 'connected',
    });
  });

  it('serves Privacy Policy, Terms of Service, and Account Deletion pages', async () => {
    const privacy = await invokeHtml(app, { method: 'GET', path: '/privacy' });
    expect(privacy.status).toBe(200);
    expect(privacy.body).toContain('Privacy Policy');
    expect(privacy.body).toContain('Google Gemini');
    expect(privacy.body).toContain('/delete-account');

    const terms = await invokeHtml(app, { method: 'GET', path: '/terms' });
    expect(terms.status).toBe(200);
    expect(terms.body).toContain('Terms of Service');

    const deletionPage = await invokeHtml(app, { method: 'GET', path: '/delete-account' });
    expect(deletionPage.status).toBe(200);
    expect(deletionPage.body).toContain('Permanently Delete My Account');
  });

  it('deletes verified local user account via POST /delete-account when password matches', async () => {
    const passwordHash = await hashPassword('Password1');
    const created = await userRepo.createLocalUser({
      email: 'delete-me@example.com',
      displayName: 'Delete Tester',
      passwordHash,
      timezone: 'UTC',
      locale: 'en',
      emailVerified: true,
    });

    const wrongPass = await invokeHtml(app, {
      method: 'POST',
      path: '/delete-account',
      formBody: 'email=delete-me%40example.com&password=WrongPassword1',
    });
    expect(wrongPass.status).toBe(401);
    expect(await userRepo.findById(created.id)).not.toBeNull();

    const validDelete = await invokeHtml(app, {
      method: 'POST',
      path: '/delete-account',
      formBody: 'email=delete-me%40example.com&password=Password1',
    });
    expect(validDelete.status).toBe(200);
    expect(validDelete.body).toContain('permanently deleted');
    expect(await userRepo.findById(created.id)).toBeNull();
  });
});
