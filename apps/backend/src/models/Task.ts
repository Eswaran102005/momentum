import mongoose, { Schema, type HydratedDocument, type InferSchemaType } from 'mongoose';
import type { Task } from '@momentum/shared';

const TaskSchema = new Schema(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    spaceId: {
      type: Schema.Types.ObjectId,
      default: null,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    notes: {
      type: String,
      default: null,
      maxlength: 4000,
    },
    status: {
      type: String,
      enum: ['inbox', 'scheduled', 'completed', 'archived'],
      default: 'scheduled',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
    },
    category: {
      type: String,
      default: null,
      trim: true,
      maxlength: 48,
    },
    dueAt: {
      type: Date,
      default: null,
    },
    reminderAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    sourceType: {
      type: String,
      enum: ['manual', 'voice', 'text', 'image', 'pdf'],
      default: 'manual',
    },
    aiConfirmed: {
      type: Boolean,
      default: true,
    },
    syncVersion: {
      type: Number,
      default: 1,
      min: 0,
    },
    clientUpdatedAt: {
      type: Date,
      default: () => new Date(),
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'tasks',
  }
);

TaskSchema.index({ ownerId: 1, deletedAt: 1, status: 1, dueAt: 1 });

export type TaskSchemaType = InferSchemaType<typeof TaskSchema>;
export type TaskDocument = HydratedDocument<TaskSchemaType>;

export const TaskModel: mongoose.Model<TaskSchemaType> =
  (mongoose.models.Task as mongoose.Model<TaskSchemaType> | undefined) ??
  mongoose.model<TaskSchemaType>('Task', TaskSchema);

export function toTask(doc: TaskDocument): Task {
  return {
    id: doc._id.toString(),
    ownerId: doc.ownerId.toString(),
    spaceId: doc.spaceId ? doc.spaceId.toString() : null,
    title: doc.title,
    notes: doc.notes ?? null,
    status: doc.status,
    priority: doc.priority,
    category: doc.category ?? null,
    dueAt: doc.dueAt ? doc.dueAt.toISOString() : null,
    reminderAt: doc.reminderAt ? doc.reminderAt.toISOString() : null,
    completedAt: doc.completedAt ? doc.completedAt.toISOString() : null,
    sourceType: doc.sourceType,
    aiConfirmed: doc.aiConfirmed,
    syncVersion: doc.syncVersion,
    clientUpdatedAt: doc.clientUpdatedAt.toISOString(),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

