import { z } from 'zod';
import { TaskSchema } from './task.js';
import { UserProfileSchema } from './user.js';

export const DashboardSummarySchema = z.object({
  todayCount: z.number().int().nonnegative(),
  inboxCount: z.number().int().nonnegative(),
  completedTodayCount: z.number().int().nonnegative(),
  upcomingCount: z.number().int().nonnegative(),
});

export type DashboardSummary = z.infer<typeof DashboardSummarySchema>;

export const DashboardResponseSchema = z.object({
  user: UserProfileSchema,
  summary: DashboardSummarySchema,
  focusTasks: z.array(TaskSchema),
  upcomingTasks: z.array(TaskSchema).optional().default([]),
  inboxTasks: z.array(TaskSchema),
  generatedAt: z.string().datetime(),
});

export type DashboardResponse = z.infer<typeof DashboardResponseSchema>;

