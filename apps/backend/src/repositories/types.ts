import type {
  CaptureItem,
  CaptureStatus,
  CreateCaptureRequest,
  CreateTaskRequest,
  SuggestedTaskItem,
  Task,
  TaskListQuery,
  UpdateProfileRequest,
  UpdateTaskRequest,
  UserProfile,
} from '@momentum/shared';

export interface UpsertUserInput {
  firebaseUid: string;
  email: string | null;
  displayName: string;
  timezone: string;
  locale: string;
}

export interface CreateLocalUserInput {
  email: string;
  displayName: string;
  passwordHash: string;
  timezone: string;
  locale: string;
  emailVerified?: boolean;
  firebaseUid?: string;
  authProvider?: 'local' | 'firebase';
}

export interface LocalAuthRecord {
  user: UserProfile;
  passwordHash: string;
}

export interface IUserRepository {
  findByFirebaseUid(firebaseUid: string): Promise<UserProfile | null>;
  findById(userId: string): Promise<UserProfile | null>;
  findByEmail(email: string): Promise<UserProfile | null>;
  upsertFromFirebase(input: UpsertUserInput): Promise<{ user: UserProfile; isNewUser: boolean }>;
  createLocalUser(input: CreateLocalUserInput): Promise<UserProfile>;
  findLocalAuthByEmail(email: string): Promise<LocalAuthRecord | null>;
  setPasswordResetToken(email: string, tokenHash: string, expiresAt: Date): Promise<boolean>;
  updateProfile(userId: string, patch: UpdateProfileRequest): Promise<UserProfile | null>;
  softDeleteUser(userId: string): Promise<boolean>;
}

export type PendingVerificationStatus = 'pending' | 'verified' | 'expired' | 'locked';

export interface PendingRegistrationRecord {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  otpHash: string | null;
  otpSalt: string | null;
  expiresAt: Date;
  resendAvailableAt: Date;
  attempts: number;
  resendCount: number;
  verificationStatus: PendingVerificationStatus;
  verificationTokenHash: string | null;
  verificationTokenExpiresAt: Date | null;
  timezone: string;
  locale: string;
  cleanupAt: Date;
  createdAt: Date;
}

export interface UpsertPendingRegistrationInput {
  email: string;
  fullName: string;
  passwordHash: string;
  otpHash: string;
  otpSalt: string;
  expiresAt: Date;
  resendAvailableAt: Date;
  resendCount: number;
  timezone: string;
  locale: string;
  cleanupAt: Date;
}

export interface IPendingRegistrationRepository {
  findByEmail(email: string): Promise<PendingRegistrationRecord | null>;
  findByVerificationTokenHash(tokenHash: string): Promise<PendingRegistrationRecord | null>;
  upsertPending(input: UpsertPendingRegistrationInput): Promise<PendingRegistrationRecord>;
  clearResendCooldown(email: string): Promise<void>;
  incrementAttempts(email: string, lock?: boolean): Promise<PendingRegistrationRecord | null>;
  markExpired(email: string): Promise<void>;
  markVerified(
    email: string,
    input: { verificationTokenHash: string; verificationTokenExpiresAt: Date; cleanupAt: Date }
  ): Promise<PendingRegistrationRecord | null>;
  deleteByEmail(email: string): Promise<void>;
}

export interface ITaskRepository {
  listByOwner(ownerId: string, query: TaskListQuery): Promise<{ tasks: Task[]; total: number }>;
  create(ownerId: string, input: CreateTaskRequest): Promise<Task>;
  findByIdForOwner(taskId: string, ownerId: string): Promise<Task | null>;
  updateForOwner(taskId: string, ownerId: string, patch: UpdateTaskRequest): Promise<Task | null>;
  softDeleteForOwner(taskId: string, ownerId: string): Promise<boolean>;
}

export interface AuditLogInput {
  actorId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  requestId: string;
  metadata?: Record<string, unknown>;
}

export interface IAuditLogRepository {
  record(entry: AuditLogInput): Promise<void>;
}

export interface ICaptureRepository {
  create(ownerId: string, input: CreateCaptureRequest): Promise<CaptureItem>;
  listByOwner(ownerId: string, limit?: number): Promise<{ captures: CaptureItem[]; total: number }>;
  findByIdForOwner(captureId: string, ownerId: string): Promise<CaptureItem | null>;
  saveExtractionResult(
    captureId: string,
    ownerId: string,
    result: { status: CaptureStatus; summary?: string | null; suggestions?: SuggestedTaskItem[]; errorMessage?: string | null }
  ): Promise<CaptureItem | null>;
  markConfirmed(
    captureId: string,
    ownerId: string,
    createdTaskIds: string[]
  ): Promise<CaptureItem | null>;
  markDiscarded(captureId: string, ownerId: string): Promise<CaptureItem | null>;
}

