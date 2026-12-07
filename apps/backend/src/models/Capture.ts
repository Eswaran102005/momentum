import type { CaptureItem, SuggestedTaskItem } from '@momentum/shared';
import mongoose, { Schema, type HydratedDocument, type InferSchemaType } from 'mongoose';

const SuggestedTaskSubSchema = new Schema(
  {
    clientSuggestionId: { type: String, required: true },
    title: { type: String, required: true, maxlength: 200 },
    notes: { type: String, default: null, maxlength: 4000 },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
    },
    category: { type: String, default: null, maxlength: 48 },
    dueAt: { type: Date, default: null },
    reminderAt: { type: Date, default: null },
    confidence: { type: Number, default: 0.7, min: 0, max: 1 },
  },
  { _id: false }
);

const CaptureSchema = new Schema(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    sourceType: {
      type: String,
      enum: ['voice', 'text', 'image', 'pdf'],
      required: true,
    },
    status: {
      type: String,
      enum: ['uploaded', 'extracting', 'pending_review', 'confirmed', 'discarded', 'failed'],
      default: 'uploaded',
    },
    rawText: {
      type: String,
      default: null,
      maxlength: 10000,
    },
    objectKey: {
      type: String,
      default: null,
      maxlength: 512,
    },
    mimeType: {
      type: String,
      default: null,
      maxlength: 120,
    },
    fileName: {
      type: String,
      default: null,
      maxlength: 180,
    },
    sizeBytes: {
      type: Number,
      default: null,
    },
    summary: {
      type: String,
      default: null,
      maxlength: 1000,
    },
    suggestions: {
      type: [SuggestedTaskSubSchema],
      default: [],
    },
    errorMessage: {
      type: String,
      default: null,
    },
    confirmedTaskIds: {
      type: [Schema.Types.ObjectId],
      default: [],
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'captures',
  }
);

CaptureSchema.index({ ownerId: 1, deletedAt: 1, createdAt: -1 });

export type CaptureSchemaType = InferSchemaType<typeof CaptureSchema>;
export type CaptureDocument = HydratedDocument<CaptureSchemaType>;

export const CaptureModel: mongoose.Model<CaptureSchemaType> =
  (mongoose.models.Capture as mongoose.Model<CaptureSchemaType> | undefined) ??
  mongoose.model<CaptureSchemaType>('Capture', CaptureSchema);

export function toCaptureItem(doc: CaptureDocument): CaptureItem {
  const suggestions: SuggestedTaskItem[] = (doc.suggestions ?? []).map((item) => ({
    clientSuggestionId: item.clientSuggestionId,
    title: item.title,
    notes: item.notes ?? null,
    priority: item.priority,
    category: item.category ?? null,
    dueAt: item.dueAt ? item.dueAt.toISOString() : null,
    reminderAt: item.reminderAt ? item.reminderAt.toISOString() : null,
    confidence: item.confidence,
  }));

  return {
    id: doc._id.toString(),
    ownerId: doc.ownerId.toString(),
    sourceType: doc.sourceType,
    status: doc.status,
    rawText: doc.rawText ?? null,
    objectKey: doc.objectKey ?? null,
    mimeType: doc.mimeType ?? null,
    fileName: doc.fileName ?? null,
    summary: doc.summary ?? null,
    suggestions,
    errorMessage: doc.errorMessage ?? null,
    confirmedTaskIds: (doc.confirmedTaskIds ?? []).map((id) => id.toString()),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

