import { z } from 'zod';

export const TaskStatusSchema = z.enum(['inbox', 'scheduled', 'completed', 'archived']);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const TaskPrioritySchema = z.enum(['low', 'medium', 'high', 'urgent']);
export type TaskPriority = z.infer<typeof TaskPrioritySchema>;

export const CaptureSourceTypeSchema = z.enum(['manual', 'voice', 'text', 'image', 'pdf']);
export type CaptureSourceType = z.infer<typeof CaptureSourceTypeSchema>;

export const TaskSchema = z.object({
  id: z.string(),
  ownerId: z.string(),
  spaceId: z.string().nullable(),
  title: z.string().min(1).max(200),
  notes: z.string().max(4000).nullable(),
  status: TaskStatusSchema,
  priority: TaskPrioritySchema,
  category: z.string().max(48).nullable(),
  dueAt: z.string().datetime().nullable(),
  reminderAt: z.string().datetime().nullable(),
  completedAt: z.string().datetime().nullable(),
  sourceType: CaptureSourceTypeSchema,
  aiConfirmed: z.boolean(),
  syncVersion: z.number().int().nonnegative(),
  clientUpdatedAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Task = z.infer<typeof TaskSchema>;

export const CreateTaskRequestSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(200),
  notes: z.string().trim().max(4000).nullable().optional(),
  status: TaskStatusSchema.optional().default('scheduled'),
  priority: TaskPrioritySchema.optional().default('medium'),
  category: z.string().trim().max(48).nullable().optional(),
  dueAt: z.string().datetime().nullable().optional(),
  reminderAt: z.string().datetime().nullable().optional(),
  sourceType: CaptureSourceTypeSchema.optional().default('manual'),
  aiConfirmed: z.boolean().optional().default(true),
  clientUpdatedAt: z.string().datetime().optional(),
});

export type CreateTaskRequest = z.infer<typeof CreateTaskRequestSchema>;

export const UpdateTaskRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    notes: z.string().trim().max(4000).nullable().optional(),
    status: TaskStatusSchema.optional(),
    priority: TaskPrioritySchema.optional(),
    category: z.string().trim().max(48).nullable().optional(),
    dueAt: z.string().datetime().nullable().optional(),
    reminderAt: z.string().datetime().nullable().optional(),
    baseSyncVersion: z.number().int().nonnegative().optional(),
    clientUpdatedAt: z.string().datetime().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one task field must be updated',
  });

export type UpdateTaskRequest = z.infer<typeof UpdateTaskRequestSchema>;

export const TaskListQuerySchema = z.object({
  status: TaskStatusSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});

export type TaskListQuery = z.infer<typeof TaskListQuerySchema>;

export const TaskListResponseSchema = z.object({
  tasks: z.array(TaskSchema),
  total: z.number().int().nonnegative(),
});

export type TaskListResponse = z.infer<typeof TaskListResponseSchema>;

