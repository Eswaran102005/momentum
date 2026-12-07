import {
  AllowedUploadMimeTypeSchema,
  PresignUploadRequestSchema,
  type PresignUploadRequest,
} from '@momentum/shared';
import express, { Router, type RequestHandler } from 'express';
import { badRequest, serviceUnavailable } from '../errors/AppError.js';
import { validateBody } from '../middleware/validate.js';
import type { IAuditLogRepository } from '../repositories/types.js';
import { LocalDiskStorageService, type IStorageService } from '../services/s3Storage.js';

export interface UploadsRouterDeps {
  authenticate: RequestHandler;
  storageService: IStorageService;
  auditRepo: IAuditLogRepository;
}

export function createUploadsRouter(deps: UploadsRouterDeps): Router {
  const router = Router();

  router.put(
    '/direct',
    express.raw({ type: '*/*', limit: '16mb' }),
    async (req, res, next) => {
      try {
        if (!(deps.storageService instanceof LocalDiskStorageService)) {
          throw serviceUnavailable('Direct local uploads are disabled when S3 is configured.');
        }

        const key = String(req.query.key ?? '');
        const expires = Number(req.query.expires ?? '0');
        const mime = String(req.query.mime ?? '');
        const sig = String(req.query.sig ?? '');

        const parsedMime = AllowedUploadMimeTypeSchema.safeParse(mime);
        if (!parsedMime.success) {
          throw badRequest('Unsupported upload MIME type');
        }

        deps.storageService.verifySignedRequest({
          method: 'PUT',
          objectKey: key,
          expires,
          mimeType: parsedMime.data,
          signature: sig,
        });

        const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
        await deps.storageService.saveUploadedBytes(key, bytes, parsedMime.data);

        res.status(200).json({ uploaded: true, objectKey: key });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/direct', async (req, res, next) => {
    try {
      if (!(deps.storageService instanceof LocalDiskStorageService)) {
        throw serviceUnavailable('Direct local downloads are disabled when S3 is configured.');
      }

      const key = String(req.query.key ?? '');
      const expires = Number(req.query.expires ?? '0');
      const sig = String(req.query.sig ?? '');

      deps.storageService.verifySignedRequest({
        method: 'GET',
        objectKey: key,
        expires,
        mimeType: '',
        signature: sig,
      });

      const bytes = await deps.storageService.getObjectBytes(key);
      res.status(200).send(bytes);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/presign',
    deps.authenticate,
    validateBody(PresignUploadRequestSchema),
    async (req, res, next) => {
      try {
        const ownerId = req.currentUser!.id;
        const input = req.body as PresignUploadRequest;
        const host = req.get('host') ?? 'localhost:4000';
        const apiBaseUrl = `${req.protocol}://${host}/api/v1`;

        const result = await deps.storageService.createPresignedUpload(ownerId, input, {
          apiBaseUrl,
        });

        await deps.auditRepo.record({
          actorId: ownerId,
          action: 'upload.presigned',
          resourceType: 'upload',
          resourceId: result.objectKey,
          requestId: req.requestId,
          metadata: { sourceType: input.sourceType, mimeType: input.mimeType },
        });

        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
