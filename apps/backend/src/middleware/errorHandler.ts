import type { ApiErrorResponse } from '@momentum/shared';
import type { NextFunction, Request, Response } from 'express';
import type { AppLogger } from '../config/logger.js';
import { AppError } from '../errors/AppError.js';

export function createErrorHandler(logger: AppLogger) {
  return (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    if (err instanceof AppError) {
      const body: ApiErrorResponse = {
        error: {
          code: err.code,
          message: err.message,
          requestId: req.requestId,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
      };
      res.status(err.statusCode).json(body);
      return;
    }

    logger.error({ err, requestId: req.requestId }, 'Unhandled server error');

    const body: ApiErrorResponse = {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred',
        requestId: req.requestId,
      },
    };
    res.status(500).json(body);
  };
}

