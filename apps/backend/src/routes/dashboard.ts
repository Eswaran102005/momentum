import type { DashboardResponse, Task } from '@momentum/shared';
import { Router, type RequestHandler } from 'express';
import type { ITaskRepository } from '../repositories/types.js';

export interface DashboardRouterDeps {
  authenticate: RequestHandler;
  taskRepo: ITaskRepository;
}

function getLocalDateKey(isoOrDate: Date | string, timeZone: string): string {
  try {
    const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
    return date.toISOString().slice(0, 10);
  }
}

function isDueTodayOrOverdue(task: Task, todayKey: string, timeZone: string): boolean {
  if (!task.dueAt) return task.status === 'scheduled';
  return getLocalDateKey(task.dueAt, timeZone) <= todayKey;
}

export function createDashboardRouter(deps: DashboardRouterDeps): Router {
  const router = Router();
  router.use(deps.authenticate);

  router.get('/', async (req, res, next) => {
    try {
      const user = req.currentUser!;
      const { tasks } = await deps.taskRepo.listByOwner(user.id, { limit: 100 });
      const now = new Date();
      const todayKey = getLocalDateKey(now, user.timezone);

      const scheduledTasks = tasks.filter((t) => t.status === 'scheduled');
      const inboxTasks = tasks.filter((t) => t.status === 'inbox');
      const completedToday = tasks.filter(
        (t) =>
          t.status === 'completed' &&
          t.completedAt !== null &&
          getLocalDateKey(t.completedAt, user.timezone) === todayKey
      );

      const focusTasks = scheduledTasks
        .filter((t) => isDueTodayOrOverdue(t, todayKey, user.timezone))
        .slice(0, 10);

      const upcomingTasks = scheduledTasks
        .filter((t) => t.dueAt !== null && getLocalDateKey(t.dueAt, user.timezone) > todayKey)
        .slice(0, 10);

      const response: DashboardResponse = {
        user,
        summary: {
          todayCount: focusTasks.length,
          inboxCount: inboxTasks.length,
          completedTodayCount: completedToday.length,
          upcomingCount: upcomingTasks.length,
        },
        focusTasks,
        upcomingTasks,
        inboxTasks: inboxTasks.slice(0, 5),
        generatedAt: now.toISOString(),
      };

      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

