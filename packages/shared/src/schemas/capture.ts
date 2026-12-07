import { z } from 'zod';
import { TaskPrioritySchema, TaskSchema } from './task.js';

export const CaptureStatusSchema = z.enum([
  'uploaded',
  'extracting',
  'pending_review',
  'confirmed',
  'discarded',
  'failed',
]);
export type CaptureStatus = z.infer<typeof CaptureStatusSchema>;

export const SmartCaptureSourceTypeSchema = z.enum(['voice', 'text', 'image', 'pdf']);
export type SmartCaptureSourceType = z.infer<typeof SmartCaptureSourceTypeSchema>;

export const AllowedUploadMimeTypeSchema = z.enum([
  'audio/m4a',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/webm',
  'audio/x-m4a',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);
export type AllowedUploadMimeType = z.infer<typeof AllowedUploadMimeTypeSchema>;

export const MAX_CAPTURE_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

export const PresignUploadRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(180),
  mimeType: AllowedUploadMimeTypeSchema,
  sizeBytes: z.number().int().min(1).max(MAX_CAPTURE_UPLOAD_BYTES),
  sourceType: z.enum(['voice', 'image', 'pdf']),
});
export type PresignUploadRequest = z.infer<typeof PresignUploadRequestSchema>;

export const PresignUploadResponseSchema = z.object({
  uploadUrl: z.string().url(),
  objectKey: z.string().min(1),
  expiresInSeconds: z.number().int().positive(),
  requiredHeaders: z.record(z.string()),
});
export type PresignUploadResponse = z.infer<typeof PresignUploadResponseSchema>;

export const SuggestedTaskItemSchema = z.object({
  clientSuggestionId: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  notes: z.string().trim().max(4000).nullable(),
  priority: TaskPrioritySchema,
  category: z.string().trim().max(48).nullable(),
  dueAt: z.string().datetime().nullable(),
  reminderAt: z.string().datetime().nullable(),
  confidence: z.number().min(0).max(1),
});
export type SuggestedTaskItem = z.infer<typeof SuggestedTaskItemSchema>;

export const AiExtractionOutputSchema = z.object({
  summary: z.string().trim().max(1000),
  suggestions: z.array(SuggestedTaskItemSchema).max(20),
});
export type AiExtractionOutput = z.infer<typeof AiExtractionOutputSchema>;

export const CreateCaptureRequestSchema = z
  .object({
    sourceType: SmartCaptureSourceTypeSchema,
    rawText: z.string().trim().max(10000).optional(),
    objectKey: z.string().trim().min(1).max(512).optional(),
    mimeType: AllowedUploadMimeTypeSchema.optional(),
    fileName: z.string().trim().min(1).max(180).optional(),
    sizeBytes: z.number().int().min(1).max(MAX_CAPTURE_UPLOAD_BYTES).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.sourceType === 'text' && (!data.rawText || data.rawText.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rawText'],
        message: 'Text capture requires non-empty text',
      });
    }
    if (data.sourceType !== 'text' && (!data.objectKey || !data.mimeType)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['objectKey'],
        message: 'Media or PDF capture requires an uploaded objectKey and mimeType',
      });
    }
  });
export type CreateCaptureRequest = z.infer<typeof CreateCaptureRequestSchema>;

export const CaptureItemSchema = z.object({
  id: z.string(),
  ownerId: z.string(),
  sourceType: SmartCaptureSourceTypeSchema,
  status: CaptureStatusSchema,
  rawText: z.string().nullable(),
  objectKey: z.string().nullable(),
  mimeType: z.string().nullable(),
  fileName: z.string().nullable(),
  summary: z.string().nullable(),
  suggestions: z.array(SuggestedTaskItemSchema),
  errorMessage: z.string().nullable(),
  confirmedTaskIds: z.array(z.string()),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type CaptureItem = z.infer<typeof CaptureItemSchema>;

export const ApprovedSuggestionInputSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(200),
  notes: z.string().trim().max(4000).nullable().optional(),
  priority: TaskPrioritySchema.default('medium'),
  category: z.string().trim().max(48).nullable().optional(),
  dueAt: z.string().datetime().nullable().optional(),
  reminderAt: z.string().datetime().nullable().optional(),
  status: z.enum(['inbox', 'scheduled']).default('scheduled'),
});
export type ApprovedSuggestionInput = z.infer<typeof ApprovedSuggestionInputSchema>;

export const ConfirmCaptureRequestSchema = z.object({
  approvedSuggestions: z.array(ApprovedSuggestionInputSchema).min(1).max(20),
});
export type ConfirmCaptureRequest = z.infer<typeof ConfirmCaptureRequestSchema>;

export const ConfirmCaptureResponseSchema = z.object({
  capture: CaptureItemSchema,
  createdTasks: z.array(TaskSchema),
});
export type ConfirmCaptureResponse = z.infer<typeof ConfirmCaptureResponseSchema>;

export const CaptureListResponseSchema = z.object({
  captures: z.array(CaptureItemSchema),
  total: z.number().int().nonnegative(),
});
export type CaptureListResponse = z.infer<typeof CaptureListResponseSchema>;

