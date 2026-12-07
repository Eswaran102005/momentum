import {
  CreateTaskRequestSchema,
  TaskListQuerySchema,
  UpdateTaskRequestSchema,
  type CreateTaskRequest,
  type TaskListQuery,
  type TaskListResponse,
  type UpdateTaskRequest,
} from '@momentum/shared';
import { Router, type RequestHandler } from 'express';
import { notFound } from '../errors/AppError.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import type { IAuditLogRepository, ITaskRepository } from '../repositories/types.js';

export interface TasksRouterDeps {
  authenticate: RequestHandler;
  taskRepo: ITaskRepository;
  auditRepo: IAuditLogRepository;
}

export function createTasksRouter(deps: TasksRouterDeps): Router {
  const router = Router();
  router.use(deps.authenticate);

  router.get('/', validateQuery(TaskListQuerySchema), async (req, res, next) => {
    try {
      const ownerId = req.currentUser!.id;
      const query = req.localsQuery as TaskListQuery;
      const result = await deps.taskRepo.listByOwner(ownerId, query);
      const response: TaskListResponse = result;
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  });

  router.post('/', validateBody(CreateTaskRequestSchema), async (req, res, next) => {
    try {
      const ownerId = req.currentUser!.id;
      const input = req.body as CreateTaskRequest;
      const task = await deps.taskRepo.create(ownerId, input);

      await deps.auditRepo.record({
        actorId: ownerId,
        action: 'task.created',
        resourceType: 'task',
        resourceId: task.id,
        requestId: req.requestId,
      });

      res.status(201).json({ task });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', validateBody(UpdateTaskRequestSchema), async (req, res, next) => {
    try {
      const ownerId = req.currentUser!.id;
      const taskId = String(req.params.id);
      const patch = req.body as UpdateTaskRequest;
      const updated = await deps.taskRepo.updateForOwner(taskId, ownerId, patch);
      if (!updated) {
        throw notFound('Task not found');
      }

      await deps.auditRepo.record({
        actorId: ownerId,
        action: 'task.updated',
        resourceType: 'task',
        resourceId: updated.id,
        requestId: req.requestId,
        metadata: { fields: Object.keys(patch) },
      });

      res.status(200).json({ task: updated });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const ownerId = req.currentUser!.id;
      const taskId = String(req.params.id);
      const deleted = await deps.taskRepo.softDeleteForOwner(taskId, ownerId);
      if (!deleted) {
        throw notFound('Task not found');
      }

      await deps.auditRepo.record({
        actorId: ownerId,
        action: 'task.deleted',
        resourceType: 'task',
        resourceId: taskId,
        requestId: req.requestId,
      });

      res.status(200).json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

