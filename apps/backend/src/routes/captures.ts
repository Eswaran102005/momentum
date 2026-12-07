import {
  ConfirmCaptureRequestSchema,
  CreateCaptureRequestSchema,
  type CaptureListResponse,
  type ConfirmCaptureRequest,
  type ConfirmCaptureResponse,
  type CreateCaptureRequest,
} from '@momentum/shared';
import { Router, type RequestHandler } from 'express';
import { aiConsentRequired, badRequest, conflict, forbidden, notFound } from '../errors/AppError.js';
import { validateBody } from '../middleware/validate.js';
import type {
  IAuditLogRepository,
  ICaptureRepository,
  ITaskRepository,
} from '../repositories/types.js';
import type { IAiExtractor } from '../services/aiExtractor.js';
import type { IStorageService } from '../services/s3Storage.js';

export interface CapturesRouterDeps {
  authenticate: RequestHandler;
  captureRepo: ICaptureRepository;
  taskRepo: ITaskRepository;
  auditRepo: IAuditLogRepository;
  aiExtractor: IAiExtractor;
  storageService: IStorageService;
}

export function createCapturesRouter(deps: CapturesRouterDeps): Router {
  const router = Router();
  router.use(deps.authenticate);

  router.get('/', async (req, res, next) => {
    try {
      const ownerId = req.currentUser!.id;
      const result = await deps.captureRepo.listByOwner(ownerId, 25);
      const response: CaptureListResponse = result;
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const ownerId = req.currentUser!.id;
      const capture = await deps.captureRepo.findByIdForOwner(String(req.params.id), ownerId);
      if (!capture) {
        throw notFound('Capture not found');
      }
      res.status(200).json({ capture });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/attachment-url', async (req, res, next) => {
    try {
      const ownerId = req.currentUser!.id;
      const capture = await deps.captureRepo.findByIdForOwner(String(req.params.id), ownerId);
      if (!capture) {
        throw notFound('Capture not found');
      }
      if (!capture.objectKey) {
        throw badRequest('This capture has no attached file');
      }
      const host = req.get('host') ?? 'localhost:4000';
      const apiBaseUrl = `${req.protocol}://${host}/api/v1`;
      const downloadUrl = await deps.storageService.createPresignedDownload(
        capture.objectKey,
        300,
        { apiBaseUrl }
      );
      res.status(200).json({ downloadUrl, expiresInSeconds: 300 });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', validateBody(CreateCaptureRequestSchema), async (req, res, next) => {
    try {
      const user = req.currentUser!;
      const input = req.body as CreateCaptureRequest;

      if (!user.aiConsentAcceptedAt) {
        throw aiConsentRequired();
      }

      if (input.objectKey && !input.objectKey.startsWith(`captures/${user.id}/`)) {
        throw forbidden('Object key does not belong to the authenticated user');
      }

      const capture = await deps.captureRepo.create(user.id, input);

      try {
        const extracted = await deps.aiExtractor.extract({
          sourceType: input.sourceType,
          timezone: user.timezone,
          nowIso: new Date().toISOString(),
          rawText: input.rawText ?? null,
          objectKey: input.objectKey ?? null,
          mimeType: input.mimeType ?? null,
        });

        const updated = await deps.captureRepo.saveExtractionResult(capture.id, user.id, {
          status: 'pending_review',
          summary: extracted.summary,
          suggestions: extracted.suggestions,
          errorMessage: null,
        });

        await deps.auditRepo.record({
          actorId: user.id,
          action: 'capture.extracted',
          resourceType: 'capture',
          resourceId: capture.id,
          requestId: req.requestId,
          metadata: {
            sourceType: input.sourceType,
            suggestionCount: extracted.suggestions.length,
          },
        });

        res.status(201).json({ capture: updated ?? capture });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'AI extraction failed';
        await deps.captureRepo.saveExtractionResult(capture.id, user.id, {
          status: 'failed',
          errorMessage: message,
        });
        throw err;
      }
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/:id/confirm',
    validateBody(ConfirmCaptureRequestSchema),
    async (req, res, next) => {
      try {
        const ownerId = req.currentUser!.id;
        const captureId = String(req.params.id);
        const body = req.body as ConfirmCaptureRequest;

        const capture = await deps.captureRepo.findByIdForOwner(captureId, ownerId);
        if (!capture) {
          throw notFound('Capture not found');
        }
        if (capture.status === 'confirmed') {
          throw conflict('Capture suggestions have already been confirmed');
        }
        if (capture.status === 'discarded') {
          throw conflict('Discarded captures cannot be confirmed');
        }

        const createdTasks = [];
        for (const item of body.approvedSuggestions) {
          const created = await deps.taskRepo.create(ownerId, {
            title: item.title,
            notes: item.notes ?? null,
            status: item.status,
            priority: item.priority,
            category: item.category ?? null,
            dueAt: item.dueAt ?? null,
            reminderAt: item.reminderAt ?? null,
            sourceType: capture.sourceType,
            aiConfirmed: true,
          });
          createdTasks.push(created);
        }

        const updated = await deps.captureRepo.markConfirmed(
          capture.id,
          ownerId,
          createdTasks.map((t) => t.id)
        );

        await deps.auditRepo.record({
          actorId: ownerId,
          action: 'capture.confirmed',
          resourceType: 'capture',
          resourceId: capture.id,
          requestId: req.requestId,
          metadata: { createdTaskCount: createdTasks.length },
        });

        const response: ConfirmCaptureResponse = {
          capture: updated ?? capture,
          createdTasks,
        };
        res.status(200).json(response);
      } catch (err) {
        next(err);
      }
    }
  );

  router.post('/:id/discard', async (req, res, next) => {
    try {
      const ownerId = req.currentUser!.id;
      const captureId = String(req.params.id);
      const updated = await deps.captureRepo.markDiscarded(captureId, ownerId);
      if (!updated) {
        throw notFound('Capture not found');
      }

      await deps.auditRepo.record({
        actorId: ownerId,
        action: 'capture.discarded',
        resourceType: 'capture',
        resourceId: captureId,
        requestId: req.requestId,
      });

      res.status(200).json({ capture: updated });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

