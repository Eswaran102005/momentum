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
  IPendingRegistrationRepository,
  ITaskRepository,
  IUserRepository,
  LocalAuthRecord,
  PendingRegistrationRecord,
  UpsertPendingRegistrationInput,
  UpsertUserInput,
} from '../src/repositories/types.js';
import type { Transporter } from 'nodemailer';
import nodemailer from 'nodemailer';
import type { ExtractionContext, IAiExtractor } from '../src/services/aiExtractor.js';
import { TransactionalEmailService, type IEmailService, type OutboundEmail } from '../src/services/emailService.js';
import {
  CompositeTokenVerifier,
  type IFirebaseAccountProvisioner,
  type TokenVerifier,
} from '../src/services/firebaseAdmin.js';
import type { IStorageService } from '../src/services/s3Storage.js';

interface TestResponse {
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
}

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
      if (payload) req.push(payload);
      req.push(null);
    });
  });
}

class MemoryUserRepo implements IUserRepository {
  public users = new Map<string, UserProfile>();
  public passwordHashes = new Map<string, string>();
  public failNextCreate = false;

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
    if (this.failNextCreate) {
      this.failNextCreate = false;
      throw new Error('Simulated MongoDB write failure');
    }
    const normalized = input.email.trim().toLowerCase();
    if (await this.findByEmail(normalized)) {
      throw conflict('An account with this email already exists.');
    }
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
    this.passwordHashes.set(user.id, input.passwordHash);
    return user;
  }
  async findLocalAuthByEmail(email: string): Promise<LocalAuthRecord | null> {
    const user = await this.findByEmail(email);
    if (!user) return null;
    const hash = this.passwordHashes.get(user.id);
    return hash ? { user, passwordHash: hash } : null;
  }
  async setPasswordResetToken(): Promise<boolean> {
    return true;
  }
  async updateProfile(_id: string, _patch: UpdateProfileRequest): Promise<UserProfile | null> {
    return null;
  }
  async softDeleteUser(id: string): Promise<boolean> {
    return this.users.delete(id);
  }
}

class MemoryPendingRepo implements IPendingRegistrationRepository {
  public records = new Map<string, PendingRegistrationRecord>();

  async findByEmail(email: string): Promise<PendingRegistrationRecord | null> {
    return this.records.get(email.trim().toLowerCase()) ?? null;
  }
  async findByVerificationTokenHash(tokenHash: string): Promise<PendingRegistrationRecord | null> {
    for (const r of this.records.values()) {
      if (r.verificationTokenHash === tokenHash) return r;
    }
    return null;
  }
  async upsertPending(input: UpsertPendingRegistrationInput): Promise<PendingRegistrationRecord> {
    const normalized = input.email.trim().toLowerCase();
    const rec: PendingRegistrationRecord = {
      id: crypto.randomUUID(),
      email: normalized,
      fullName: input.fullName,
      passwordHash: input.passwordHash,
      otpHash: input.otpHash,
      otpSalt: input.otpSalt,
      expiresAt: input.expiresAt,
      resendAvailableAt: input.resendAvailableAt,
      attempts: 0,
      resendCount: input.resendCount,
      verificationStatus: 'pending',
      verificationTokenHash: null,
      verificationTokenExpiresAt: null,
      timezone: input.timezone,
      locale: input.locale,
      cleanupAt: input.cleanupAt,
      createdAt: new Date(),
    };
    this.records.set(normalized, rec);
    return rec;
  }
  async clearResendCooldown(email: string): Promise<void> {
    const rec = this.records.get(email.trim().toLowerCase());
    if (rec) rec.resendAvailableAt = new Date(0);
  }
  async incrementAttempts(email: string, lock = false): Promise<PendingRegistrationRecord | null> {
    const rec = this.records.get(email.trim().toLowerCase());
    if (!rec) return null;
    rec.attempts += 1;
    if (lock) {
      rec.verificationStatus = 'locked';
      rec.otpHash = null;
      rec.otpSalt = null;
    }
    return rec;
  }
  async markExpired(email: string): Promise<void> {
    const rec = this.records.get(email.trim().toLowerCase());
    if (rec) {
      rec.verificationStatus = 'expired';
      rec.otpHash = null;
      rec.otpSalt = null;
    }
  }
  async markVerified(
    email: string,
    input: { verificationTokenHash: string; verificationTokenExpiresAt: Date; cleanupAt: Date }
  ): Promise<PendingRegistrationRecord | null> {
    const rec = this.records.get(email.trim().toLowerCase());
    if (!rec) return null;
    rec.verificationStatus = 'verified';
    rec.otpHash = null;
    rec.otpSalt = null;
    rec.verificationTokenHash = input.verificationTokenHash;
    rec.verificationTokenExpiresAt = input.verificationTokenExpiresAt;
    rec.cleanupAt = input.cleanupAt;
    return rec;
  }
  async deleteByEmail(email: string): Promise<void> {
    this.records.delete(email.trim().toLowerCase());
  }
}

class SpyEmailService implements IEmailService {
  public sent: OutboundEmail[] = [];
  public failNext = false;

  isConfigured(): boolean {
    return true;
  }
  async sendEmail(message: OutboundEmail): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw serviceUnavailable('Email provider temporarily unreachable');
    }
    this.sent.push(message);
  }
  extractLastOtp(): string {
    const last = this.sent[this.sent.length - 1];
    const match = last?.text.match(/(\d\s\d\s\d\s\d\s\d\s\d)/);
    return match ? match[1]!.replace(/\s+/g, '') : '';
  }
}

class MockFirebaseProvisioner implements IFirebaseAccountProvisioner {
  public createdUids: string[] = [];
  public deletedUids: string[] = [];
  public emails = new Map<string, string>();
  public enabled = true;

  isConfigured(): boolean {
    return this.enabled;
  }
  async findUserByEmail(email: string): Promise<{ uid: string } | null> {
    const uid = this.emails.get(email.trim().toLowerCase());
    return uid ? { uid } : null;
  }
  async createVerifiedUser(input: { email: string }): Promise<{ uid: string; customToken: string }> {
    const uid = `fb-uid-${crypto.randomUUID().slice(0, 8)}`;
    this.emails.set(input.email.trim().toLowerCase(), uid);
    this.createdUids.push(uid);
    return { uid, customToken: `custom-token-${uid}` };
  }
  async deleteUser(uid: string): Promise<void> {
    this.deletedUids.push(uid);
    for (const [email, mappedUid] of this.emails.entries()) {
      if (mappedUid === uid) this.emails.delete(email);
    }
  }
}

class MemoryTaskRepo implements ITaskRepository {
  async listByOwner(_ownerId: string, _query: TaskListQuery): Promise<{ tasks: Task[]; total: number }> {
    return { tasks: [], total: 0 };
  }
  async create(_ownerId: string, _input: CreateTaskRequest): Promise<Task> {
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

class DisabledFirebaseVerifier implements TokenVerifier {
  isConfigured(): boolean {
    return false;
  }
  async verifyIdToken(): Promise<never> {
    throw unauthorized();
  }
}

const noopAiExtractor: IAiExtractor = {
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

describe('Email OTP registration flow', () => {
  let userRepo: MemoryUserRepo;
  let pendingRepo: MemoryPendingRepo;
  let emailService: SpyEmailService;
  let app: Express;

  beforeEach(() => {
    userRepo = new MemoryUserRepo();
    pendingRepo = new MemoryPendingRepo();
    emailService = new SpyEmailService();
    const env = loadEnv({
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      JWT_SECRET: 'test-jwt-secret-must-be-long-enough-123',
      OTP_HMAC_SECRET: 'test-otp-hmac-secret-123456',
    });

    app = createApp({
      env,
      logger: createLogger('silent'),
      tokenVerifier: new CompositeTokenVerifier(new DisabledFirebaseVerifier(), env.jwtSecret),
      isFirebaseConfigured: false,
      userRepo,
      pendingRegistrationRepo: pendingRepo,
      taskRepo: new MemoryTaskRepo(),
      captureRepo: new MemoryCaptureRepo(),
      auditRepo: new MemoryAuditRepo(),
      aiExtractor: noopAiExtractor,
      emailService,
      storageService: noopStorage,
      getDatabaseStatus: () => 'connected',
    });
  });

  it('completes valid registration -> email delivery -> OTP verify -> account creation & login', async () => {
    const reqOtp = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/register/request-otp',
      body: {
        fullName: 'Alex Rivera',
        email: 'Alex@Example.com',
        password: 'Password1',
        confirmPassword: 'Password1',
        timezone: 'America/New_York',
      },
    });

    expect(reqOtp.status).toBe(200);
    expect(reqOtp.body.maskedEmail).toBe('al***@example.com');
    expect(reqOtp.body.otp).toBeUndefined();
    expect(userRepo.users.size).toBe(0); // Account NOT created before verification

    expect(emailService.sent).toHaveLength(1);
    const mail = emailService.sent[0]!;
    expect(mail.subject).toBe('Verify your MOMENTUM account');
    expect(mail.html).toContain('MOMENTUM');
    expect(mail.html).toContain('Expires in 5 minutes');
    expect(mail.html).toContain('#800021');

    const otpCode = emailService.extractLastOtp();
    expect(otpCode).toMatch(/^\d{6}$/);

    // Verify stored hash is not plaintext OTP or password
    const pending = await pendingRepo.findByEmail('alex@example.com');
    expect(pending).not.toBeNull();
    expect(pending!.otpHash).not.toBe(otpCode);
    expect(pending!.passwordHash).not.toBe('Password1');

    const verify = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/register/verify-otp',
      body: {
        email: 'alex@example.com',
        otp: otpCode,
      },
    });
    expect(verify.status).toBe(200);
    expect(typeof verify.body.verificationToken).toBe('string');

    // OTP cannot be reused after verification
    const replayOtp = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/register/verify-otp',
      body: { email: 'alex@example.com', otp: otpCode },
    });
    expect(replayOtp.status).toBe(400);

    const complete = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/register/complete',
      body: {
        verificationToken: verify.body.verificationToken,
        timezone: 'America/New_York',
      },
    });
    expect(complete.status).toBe(201);
    expect(complete.body.user.email).toBe('alex@example.com');
    expect(complete.body.user.emailVerified).toBe(true);
    expect(typeof complete.body.accessToken).toBe('string');
    expect(await pendingRepo.findByEmail('alex@example.com')).toBeNull();

    // Duplicate complete attempt rejected
    const duplicateComplete = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/register/complete',
      body: { verificationToken: verify.body.verificationToken },
    });
    expect(duplicateComplete.status).toBe(401);

    // Sign in with verified account works
    const login = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/login',
      body: { email: 'alex@example.com', password: 'Password1' },
    });
    expect(login.status).toBe(200);
    expect(login.body.user.emailVerified).toBe(true);
  });

  it('rejects invalid email, empty fields, weak password, and mismatched passwords', async () => {
    const res = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/register/request-otp',
      body: {
        fullName: '',
        email: 'bad-email',
        password: 'weak',
        confirmPassword: 'different',
      },
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects already registered email cleanly without leaking user details', async () => {
    await userRepo.createLocalUser({
      email: 'taken@example.com',
      displayName: 'Existing User',
      passwordHash: 'hash',
      timezone: 'UTC',
      locale: 'en',
      emailVerified: true,
    });

    const res = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/register/request-otp',
      body: {
        fullName: 'New Name',
        email: 'taken@example.com',
        password: 'Password1',
        confirmPassword: 'Password1',
      },
    });
    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body)).not.toContain('Existing User');
  });

  it('locks after 5 incorrect OTP attempts and rejects expired codes', async () => {
    await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/register/request-otp',
      body: {
        fullName: 'Attempt Tester',
        email: 'attempts@example.com',
        password: 'Password1',
        confirmPassword: 'Password1',
      },
    });

    for (let i = 0; i < 4; i += 1) {
      const bad = await invokeApp(app, {
        method: 'POST',
        path: '/api/v1/auth/register/verify-otp',
        body: { email: 'attempts@example.com', otp: '000000' },
      });
      expect(bad.status).toBe(400);
      expect(bad.body.error.message).toMatch(/attempts? remaining/);
    }

    const fifth = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/register/verify-otp',
      body: { email: 'attempts@example.com', otp: '000000' },
    });
    expect(fifth.status).toBe(429);
    expect(fifth.body.error.code).toBe('RATE_LIMITED');

    // Test expired OTP state cleanly
    await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/register/request-otp',
      body: {
        fullName: 'Expiry Tester',
        email: 'expiry@example.com',
        password: 'Password1',
        confirmPassword: 'Password1',
      },
    });
    const pending = await pendingRepo.findByEmail('expiry@example.com');
    pending!.expiresAt = new Date(Date.now() - 10_000);
    const expiredOtp = emailService.extractLastOtp();

    const verifyExpired = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/register/verify-otp',
      body: { email: 'expiry@example.com', otp: expiredOtp },
    });
    expect(verifyExpired.status).toBe(400);
    expect(verifyExpired.body.error.message).toBe('Your verification code has expired');
  });

  it('enforces resend cooldown and invalidates previous OTP upon resend', async () => {
    await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/register/request-otp',
      body: {
        fullName: 'Resend Tester',
        email: 'resend@example.com',
        password: 'Password1',
        confirmPassword: 'Password1',
      },
    });
    const firstOtp = emailService.extractLastOtp();

    // Repeated request within 30s cooldown blocked
    const earlyResend = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/resend-otp',
      body: { email: 'resend@example.com' },
    });
    expect(earlyResend.status).toBe(429);

    // Clear cooldown to simulate >= 30s elapsed
    await pendingRepo.clearResendCooldown('resend@example.com');
    const resendOk = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/resend-otp',
      body: { email: 'resend@example.com' },
    });
    expect(resendOk.status).toBe(200);
    const secondOtp = emailService.extractLastOtp();

    // Old OTP is invalidated (if secondOtp happens to differ)
    if (firstOtp !== secondOtp) {
      const oldVerify = await invokeApp(app, {
        method: 'POST',
        path: '/api/v1/auth/register/verify-otp',
        body: { email: 'resend@example.com', otp: firstOtp },
      });
      expect(oldVerify.status).toBe(400);
    }

    const newVerify = await invokeApp(app, {
      method: 'POST',
      path: '/api/v1/auth/register/verify-otp',
      body: { email: 'resend@example.com', otp: secondOtp },
    });
    expect(newVerify.status).toBe(200);
  });

  it('creates verified Firebase user and rolls back Firebase user if MongoDB write fails', async () => {
    const firebaseProvisioner = new MockFirebaseProvisioner();
    const env = loadEnv({
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      JWT_SECRET: 'test-jwt-secret-must-be-long-enough-123',
    });
    const fbApp = createApp({
      env,
      logger: createLogger('silent'),
      tokenVerifier: new CompositeTokenVerifier(new DisabledFirebaseVerifier(), env.jwtSecret),
      isFirebaseConfigured: true,
      firebaseProvisioner,
      userRepo,
      pendingRegistrationRepo: pendingRepo,
      taskRepo: new MemoryTaskRepo(),
      captureRepo: new MemoryCaptureRepo(),
      auditRepo: new MemoryAuditRepo(),
      aiExtractor: noopAiExtractor,
      emailService,
      storageService: noopStorage,
      getDatabaseStatus: () => 'connected',
    });

    await invokeApp(fbApp, {
      method: 'POST',
      path: '/api/v1/auth/register/request-otp',
      body: {
        fullName: 'FB User',
        email: 'fbuser@example.com',
        password: 'Password1',
        confirmPassword: 'Password1',
      },
    });
    const otp = emailService.extractLastOtp();
    const verified = await invokeApp(fbApp, {
      method: 'POST',
      path: '/api/v1/auth/register/verify-otp',
      body: { email: 'fbuser@example.com', otp },
    });

    // Simulate MongoDB write failure on first completion -> verifies Firebase rollback
    userRepo.failNextCreate = true;
    const failedComplete = await invokeApp(fbApp, {
      method: 'POST',
      path: '/api/v1/auth/register/complete',
      body: {
        verificationToken: verified.body.verificationToken,
        password: 'Password1',
      },
    });
    expect(failedComplete.status).toBe(500);
    expect(firebaseProvisioner.createdUids).toHaveLength(1);
    expect(firebaseProvisioner.deletedUids).toEqual(firebaseProvisioner.createdUids);

    // Retry succeeds cleanly and issues customToken + MongoDB profile
    const retryComplete = await invokeApp(fbApp, {
      method: 'POST',
      path: '/api/v1/auth/register/complete',
      body: {
        verificationToken: verified.body.verificationToken,
        password: 'Password1',
      },
    });
    expect(retryComplete.status).toBe(201);
    expect(retryComplete.body.customToken).toContain('custom-token-');
    expect(retryComplete.body.user.emailVerified).toBe(true);
  });

  it('never simulates OTP delivery when email service is unconfigured', async () => {
    const env = loadEnv({
      NODE_ENV: 'production',
      JWT_SECRET: 'strong-production-secret-at-least-32-chars',
      LOG_LEVEL: 'silent',
    });
    const realEmailService = new TransactionalEmailService(env, createLogger('silent'));
    expect(realEmailService.isConfigured()).toBe(false);
    await expect(
      realEmailService.sendEmail({
        to: 'user@example.com',
        subject: 'Verify your MOMENTUM account',
        html: '<p>code</p>',
        text: 'code',
      })
    ).rejects.toThrow('SMTP email delivery is not configured');
  });

  it('sends MIME OTP email via Nodemailer SMTP transport and handles SMTP connection/auth errors', async () => {
    const env = loadEnv({
      NODE_ENV: 'test',
      JWT_SECRET: 'test-jwt-secret-must-be-long-enough-123',
      LOG_LEVEL: 'silent',
      EMAIL_PROVIDER: 'smtp',
      EMAIL_FROM: 'MOMENTUM <sender@gmail.com>',
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: '587',
      SMTP_SECURE: 'false',
      SMTP_USER: 'sender@gmail.com',
      SMTP_PASS: 'app-password-placeholder',
    });

    const streamTransport = nodemailer.createTransport({
      streamTransport: true,
      newline: 'unix',
      buffer: true,
    });
    const smtpEmailService = new TransactionalEmailService(
      env,
      createLogger('silent'),
      streamTransport
    );

    const sentRawChunks: string[] = [];
    const origSendMail = streamTransport.sendMail.bind(streamTransport);
    streamTransport.sendMail = (async (mailOptions) => {
      const result = await origSendMail(mailOptions);
      if (Buffer.isBuffer(result.message)) {
        sentRawChunks.push(result.message.toString('utf8'));
      }
      return result;
    }) as typeof streamTransport.sendMail;

    const smtpApp = createApp({
      env,
      logger: createLogger('silent'),
      tokenVerifier: new CompositeTokenVerifier(new DisabledFirebaseVerifier(), env.jwtSecret),
      isFirebaseConfigured: false,
      userRepo,
      pendingRegistrationRepo: pendingRepo,
      taskRepo: new MemoryTaskRepo(),
      captureRepo: new MemoryCaptureRepo(),
      auditRepo: new MemoryAuditRepo(),
      aiExtractor: noopAiExtractor,
      emailService: smtpEmailService,
      storageService: noopStorage,
      getDatabaseStatus: () => 'connected',
    });

    const reqOtp = await invokeApp(smtpApp, {
      method: 'POST',
      path: '/api/v1/auth/register/request-otp',
      body: {
        fullName: 'Gmail User',
        email: 'gmailuser@example.com',
        password: 'Password1',
        confirmPassword: 'Password1',
      },
    });
    expect(reqOtp.status).toBe(200);
    expect(sentRawChunks).toHaveLength(1);
    const rawMime = sentRawChunks[0]!;
    expect(rawMime).toContain('From: MOMENTUM <sender@gmail.com>');
    expect(rawMime).toContain('Subject: Verify your MOMENTUM account');
    expect(rawMime).toContain('MOMENTUM');

    const otpMatch = rawMime.match(/(\d\s\d\s\d\s\d\s\d\s\d)/);
    expect(otpMatch).not.toBeNull();
    const otp = otpMatch![1]!.replace(/\s+/g, '');

    const verify = await invokeApp(smtpApp, {
      method: 'POST',
      path: '/api/v1/auth/register/verify-otp',
      body: { email: 'gmailuser@example.com', otp },
    });
    expect(verify.status).toBe(200);

    // Verify SMTP auth & connection error mapping
    const authFailTransport = {
      verify: async () => {
        throw Object.assign(new Error('Invalid login'), { code: 'EAUTH', responseCode: 535 });
      },
      sendMail: async () => {
        throw Object.assign(new Error('Invalid login'), { code: 'EAUTH', responseCode: 535 });
      },
    } as unknown as Transporter;
    const authFailService = new TransactionalEmailService(
      env,
      createLogger('silent'),
      authFailTransport
    );
    await expect(authFailService.verifyConnection()).rejects.toThrow(
      'SMTP authentication failed'
    );
    await expect(
      authFailService.sendEmail({
        to: 'user@example.com',
        subject: 'Verify your MOMENTUM account',
        html: '<p>test</p>',
        text: 'test',
      })
    ).rejects.toThrow('SMTP authentication failed');

    const connFailTransport = {
      sendMail: async () => {
        throw Object.assign(new Error('Connection refused'), { code: 'ECONNREFUSED' });
      },
    } as unknown as Transporter;
    const connFailService = new TransactionalEmailService(
      env,
      createLogger('silent'),
      connFailTransport
    );
    await expect(
      connFailService.sendEmail({
        to: 'user@example.com',
        subject: 'Verify your MOMENTUM account',
        html: '<p>test</p>',
        text: 'test',
      })
    ).rejects.toThrow('Unable to connect to the SMTP email server');

    // Verify SMTP_FROM & CLIENT_URL parsing and production placeholder rejection
    const customEnv = loadEnv({
      NODE_ENV: 'production',
      JWT_SECRET: 'strong-production-secret-at-least-32-chars',
      SMTP_HOST: 'smtp.ethereal.email',
      SMTP_PORT: '587',
      SMTP_USER: 'attendance_system@demo.edu',
      SMTP_PASS: 'secret_pass',
      SMTP_FROM: 'MOMENTUM Admin <noreply@momentum.app>',
      CLIENT_URL: 'http://localhost:3000',
    });
    expect(customEnv.emailFrom).toBe('MOMENTUM Admin <noreply@momentum.app>');
    expect(customEnv.corsOrigins).toContain('http://localhost:3000');

    const prodPlaceholderService = new TransactionalEmailService(
      customEnv,
      createLogger('silent')
    );
    expect(prodPlaceholderService.isConfigured()).toBe(false);
  });
});

