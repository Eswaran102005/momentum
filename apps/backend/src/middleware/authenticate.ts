import type { NextFunction, Request, Response } from 'express';
import { unauthorized } from '../errors/AppError.js';
import type { IUserRepository } from '../repositories/types.js';
import type { TokenVerifier } from '../services/firebaseAdmin.js';

function extractBearerToken(req: Request): string {
  const header = req.header('authorization');
  if (!header) {
    throw unauthorized('Missing Authorization header');
  }
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    throw unauthorized('Authorization header must use Bearer token scheme');
  }
  return token.trim();
}

export function requireFirebaseToken(tokenVerifier: TokenVerifier) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = extractBearerToken(req);
      req.authClaims = await tokenVerifier.verifyIdToken(token);
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireAuthenticatedUser(tokenVerifier: TokenVerifier, userRepo: IUserRepository) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = extractBearerToken(req);
      const claims = await tokenVerifier.verifyIdToken(token);
      req.authClaims = claims;

      const user = await userRepo.findByFirebaseUid(claims.uid);
      if (!user) {
        throw unauthorized('User session not initialized. Call POST /api/v1/auth/session first.');
      }

      req.currentUser = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}

