import { UpdateProfileRequestSchema, type UpdateProfileRequest } from '@momentum/shared';
import { Router, type RequestHandler } from 'express';
import { notFound } from '../errors/AppError.js';
import { validateBody } from '../middleware/validate.js';
import type { IAuditLogRepository, IUserRepository } from '../repositories/types.js';

export interface MeRouterDeps {
  authenticate: RequestHandler;
  userRepo: IUserRepository;
  auditRepo: IAuditLogRepository;
}

export function createMeRouter(deps: MeRouterDeps): Router {
  const router = Router();

  router.use(deps.authenticate);

  router.get('/', (req, res) => {
    res.status(200).json({ user: req.currentUser });
  });

  router.patch('/', validateBody(UpdateProfileRequestSchema), async (req, res, next) => {
    try {
      const userId = req.currentUser!.id;
      const patch = req.body as UpdateProfileRequest;
      const updated = await deps.userRepo.updateProfile(userId, patch);
      if (!updated) {
        throw notFound('User account not found');
      }

      await deps.auditRepo.record({
        actorId: userId,
        action: 'user.profile_updated',
        resourceType: 'user',
        resourceId: userId,
        requestId: req.requestId,
        metadata: { fields: Object.keys(patch) },
      });

      res.status(200).json({ user: updated });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/', async (req, res, next) => {
    try {
      const userId = req.currentUser!.id;
      const deleted = await deps.userRepo.softDeleteUser(userId);
      if (!deleted) {
        throw notFound('User account not found');
      }

      await deps.auditRepo.record({
        actorId: userId,
        action: 'user.account_deleted',
        resourceType: 'user',
        resourceId: userId,
        requestId: req.requestId,
      });

      res.status(200).json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

