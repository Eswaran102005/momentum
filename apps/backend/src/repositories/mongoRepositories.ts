import crypto from 'node:crypto';
import mongoose from 'mongoose';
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
import { conflict } from '../errors/AppError.js';
import { AuditLogModel } from '../models/AuditLog.js';
import { CaptureModel, toCaptureItem } from '../models/Capture.js';
import { TaskModel, toTask, type TaskSchemaType } from '../models/Task.js';
import { UserModel, toUserProfile } from '../models/User.js';
import type {
  AuditLogInput,
  CreateLocalUserInput,
  IAuditLogRepository,
  ICaptureRepository,
  ITaskRepository,
  IUserRepository,
  LocalAuthRecord,
  UpsertUserInput,
} from './types.js';

export class MongoUserRepository implements IUserRepository {
  async findByFirebaseUid(firebaseUid: string): Promise<UserProfile | null> {
    const doc = await UserModel.findOne({ firebaseUid, deletedAt: null });
    return doc ? toUserProfile(doc) : null;
  }

  async findById(userId: string): Promise<UserProfile | null> {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return null;
    }
    const doc = await UserModel.findOne({ _id: userId, deletedAt: null });
    return doc ? toUserProfile(doc) : null;
  }

  async findByEmail(email: string): Promise<UserProfile | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const doc = await UserModel.findOne({ email: normalizedEmail, deletedAt: null });
    return doc ? toUserProfile(doc) : null;
  }

  async upsertFromFirebase(
    input: UpsertUserInput
  ): Promise<{ user: UserProfile; isNewUser: boolean }> {
    const existing = await UserModel.findOne({ firebaseUid: input.firebaseUid });

    if (existing) {
      if (existing.deletedAt !== null) {
        existing.deletedAt = null;
      }
      if (input.email && existing.email !== input.email) {
        existing.email = input.email;
      }
      if (input.timezone && existing.timezone === 'UTC') {
        existing.timezone = input.timezone;
      }
      await existing.save();
      return { user: toUserProfile(existing), isNewUser: false };
    }

    const created = await UserModel.create({
      firebaseUid: input.firebaseUid,
      email: input.email,
      displayName: input.displayName,
      timezone: input.timezone,
      locale: input.locale,
    });

    return { user: toUserProfile(created), isNewUser: true };
  }

  async createLocalUser(input: CreateLocalUserInput): Promise<UserProfile> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await UserModel.findOne({
      email: normalizedEmail,
      deletedAt: null,
    });
    if (existing) {
      throw conflict('An account with this email already exists.');
    }

    const created = await UserModel.create({
      firebaseUid: input.firebaseUid ?? `local:${crypto.randomUUID()}`,
      authProvider: input.authProvider ?? 'local',
      email: normalizedEmail,
      emailVerified: input.emailVerified ?? false,
      passwordHash: input.passwordHash,
      fullName: input.displayName,
      displayName: input.displayName,
      timezone: input.timezone,
      locale: input.locale,
    });

    return toUserProfile(created);
  }

  async findLocalAuthByEmail(email: string): Promise<LocalAuthRecord | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const doc = await UserModel.findOne({
      email: normalizedEmail,
      authProvider: 'local',
      deletedAt: null,
    }).select('+passwordHash');

    if (!doc || !doc.passwordHash) {
      return null;
    }

    return {
      user: toUserProfile(doc),
      passwordHash: doc.passwordHash,
    };
  }

  async setPasswordResetToken(
    email: string,
    tokenHash: string,
    expiresAt: Date
  ): Promise<boolean> {
    const normalizedEmail = email.trim().toLowerCase();
    const result = await UserModel.updateOne(
      { email: normalizedEmail, authProvider: 'local', deletedAt: null },
      { $set: { passwordResetTokenHash: tokenHash, passwordResetExpiresAt: expiresAt } }
    );
    return result.modifiedCount > 0;
  }

  async updateProfile(userId: string, patch: UpdateProfileRequest): Promise<UserProfile | null> {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return null;
    }

    const doc = await UserModel.findOne({ _id: userId, deletedAt: null });
    if (!doc) {
      return null;
    }

    if (patch.displayName !== undefined) doc.displayName = patch.displayName;
    if (patch.timezone !== undefined) doc.timezone = patch.timezone;
    if (patch.locale !== undefined) doc.locale = patch.locale;
    if (patch.themePreference !== undefined) doc.themePreference = patch.themePreference;
    if (patch.onboardingCompleted !== undefined) {
      doc.onboardingCompleted = patch.onboardingCompleted;
    }
    if (patch.acceptAiConsent === true && doc.aiConsentAcceptedAt === null) {
      doc.aiConsentAcceptedAt = new Date();
    }
    if (patch.notificationPreferences !== undefined) {
      doc.notificationPreferences = {
        ...doc.notificationPreferences,
        ...patch.notificationPreferences,
      };
    }

    await doc.save();
    return toUserProfile(doc);
  }

  async softDeleteUser(userId: string): Promise<boolean> {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return false;
    }

    const now = new Date();
    const result = await UserModel.updateOne(
      { _id: userId, deletedAt: null },
      {
        $set: {
          deletedAt: now,
          email: null,
          displayName: 'Deleted User',
          passwordHash: null,
          passwordResetTokenHash: null,
          passwordResetExpiresAt: null,
        },
      }
    );

    await TaskModel.updateMany({ ownerId: userId, deletedAt: null }, { $set: { deletedAt: now } });
    await CaptureModel.updateMany({ ownerId: userId, deletedAt: null }, { $set: { deletedAt: now } });

    return result.modifiedCount > 0;
  }
}

export class MongoTaskRepository implements ITaskRepository {
  async listByOwner(
    ownerId: string,
    query: TaskListQuery
  ): Promise<{ tasks: Task[]; total: number }> {
    const filter: mongoose.QueryFilter<TaskSchemaType> = {
      ownerId,
      deletedAt: null,
    };
    if (query.status) {
      filter.status = query.status;
    }

    const [docs, total] = await Promise.all([
      TaskModel.find(filter).sort({ createdAt: -1 }).limit(query.limit),
      TaskModel.countDocuments(filter),
    ]);

    return {
      tasks: docs.map(toTask),
      total,
    };
  }

  async create(ownerId: string, input: CreateTaskRequest): Promise<Task> {
    const doc = await TaskModel.create({
      ownerId,
      title: input.title,
      notes: input.notes ?? null,
      status: input.status,
      priority: input.priority,
      category: input.category ?? null,
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
      reminderAt: input.reminderAt ? new Date(input.reminderAt) : null,
      completedAt: input.status === 'completed' ? new Date() : null,
      sourceType: input.sourceType,
      aiConfirmed: input.aiConfirmed,
      clientUpdatedAt: input.clientUpdatedAt ? new Date(input.clientUpdatedAt) : new Date(),
    });

    return toTask(doc);
  }

  async findByIdForOwner(taskId: string, ownerId: string): Promise<Task | null> {
    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return null;
    }
    const doc = await TaskModel.findOne({ _id: taskId, ownerId, deletedAt: null });
    return doc ? toTask(doc) : null;
  }

  async updateForOwner(
    taskId: string,
    ownerId: string,
    patch: UpdateTaskRequest
  ): Promise<Task | null> {
    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return null;
    }

    const doc = await TaskModel.findOne({ _id: taskId, ownerId, deletedAt: null });
    if (!doc) {
      return null;
    }

    if (patch.baseSyncVersion !== undefined && patch.baseSyncVersion < doc.syncVersion) {
      throw conflict('Task has a newer server version', {
        serverTask: toTask(doc),
      });
    }

    if (patch.title !== undefined) doc.title = patch.title;
    if (patch.notes !== undefined) doc.notes = patch.notes;
    if (patch.priority !== undefined) doc.priority = patch.priority;
    if (patch.category !== undefined) doc.category = patch.category;
    if (patch.dueAt !== undefined) doc.dueAt = patch.dueAt ? new Date(patch.dueAt) : null;
    if (patch.reminderAt !== undefined) {
      doc.reminderAt = patch.reminderAt ? new Date(patch.reminderAt) : null;
    }
    if (patch.status !== undefined) {
      doc.status = patch.status;
      doc.completedAt = patch.status === 'completed' ? new Date() : null;
    }

    doc.syncVersion += 1;
    doc.clientUpdatedAt = patch.clientUpdatedAt ? new Date(patch.clientUpdatedAt) : new Date();

    await doc.save();
    return toTask(doc);
  }

  async softDeleteForOwner(taskId: string, ownerId: string): Promise<boolean> {
    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return false;
    }
    const res = await TaskModel.updateOne(
      { _id: taskId, ownerId, deletedAt: null },
      { $set: { deletedAt: new Date() }, $inc: { syncVersion: 1 } }
    );
    return res.modifiedCount > 0;
  }
}

export class MongoAuditLogRepository implements IAuditLogRepository {
  async record(entry: AuditLogInput): Promise<void> {
    await AuditLogModel.create({
      actorId: entry.actorId,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      requestId: entry.requestId,
      metadata: entry.metadata ?? {},
    });
  }
}

export class MongoCaptureRepository implements ICaptureRepository {
  async create(ownerId: string, input: CreateCaptureRequest): Promise<CaptureItem> {
    const doc = await CaptureModel.create({
      ownerId,
      sourceType: input.sourceType,
      status: input.sourceType === 'text' ? 'extracting' : 'uploaded',
      rawText: input.rawText ?? null,
      objectKey: input.objectKey ?? null,
      mimeType: input.mimeType ?? null,
      fileName: input.fileName ?? null,
      sizeBytes: input.sizeBytes ?? null,
    });

    return toCaptureItem(doc);
  }

  async listByOwner(
    ownerId: string,
    limit = 25
  ): Promise<{ captures: CaptureItem[]; total: number }> {
    const filter = { ownerId, deletedAt: null };
    const [docs, total] = await Promise.all([
      CaptureModel.find(filter).sort({ createdAt: -1 }).limit(limit),
      CaptureModel.countDocuments(filter),
    ]);
    return {
      captures: docs.map(toCaptureItem),
      total,
    };
  }

  async findByIdForOwner(captureId: string, ownerId: string): Promise<CaptureItem | null> {
    if (!mongoose.Types.ObjectId.isValid(captureId)) {
      return null;
    }
    const doc = await CaptureModel.findOne({ _id: captureId, ownerId, deletedAt: null });
    return doc ? toCaptureItem(doc) : null;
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
    if (!mongoose.Types.ObjectId.isValid(captureId)) {
      return null;
    }
    const doc = await CaptureModel.findOne({ _id: captureId, ownerId, deletedAt: null });
    if (!doc) {
      return null;
    }

    doc.status = result.status;
    if (result.summary !== undefined) doc.summary = result.summary;
    if (result.errorMessage !== undefined) doc.errorMessage = result.errorMessage;
    if (result.suggestions !== undefined) {
      doc.set(
        'suggestions',
        result.suggestions.map((s) => ({
          clientSuggestionId: s.clientSuggestionId,
          title: s.title,
          notes: s.notes,
          priority: s.priority,
          category: s.category,
          dueAt: s.dueAt ? new Date(s.dueAt) : null,
          reminderAt: s.reminderAt ? new Date(s.reminderAt) : null,
          confidence: s.confidence,
        }))
      );
    }

    await doc.save();
    return toCaptureItem(doc);
  }

  async markConfirmed(
    captureId: string,
    ownerId: string,
    createdTaskIds: string[]
  ): Promise<CaptureItem | null> {
    if (!mongoose.Types.ObjectId.isValid(captureId)) {
      return null;
    }
    const doc = await CaptureModel.findOne({ _id: captureId, ownerId, deletedAt: null });
    if (!doc) {
      return null;
    }

    doc.status = 'confirmed';
    doc.confirmedTaskIds = createdTaskIds.map((id) => new mongoose.Types.ObjectId(id));
    await doc.save();
    return toCaptureItem(doc);
  }

  async markDiscarded(captureId: string, ownerId: string): Promise<CaptureItem | null> {
    if (!mongoose.Types.ObjectId.isValid(captureId)) {
      return null;
    }
    const doc = await CaptureModel.findOne({ _id: captureId, ownerId, deletedAt: null });
    if (!doc) {
      return null;
    }
    doc.status = 'discarded';
    await doc.save();
    return toCaptureItem(doc);
  }
}

