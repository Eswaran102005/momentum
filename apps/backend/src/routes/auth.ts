import crypto from 'node:crypto';
import {
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  RegisterRequestSchema,
  SessionBootstrapRequestSchema,
  type AuthSessionResponse,
  type ForgotPasswordRequest,
  type LocalAuthResponse,
  type LoginRequest,
  type RegisterRequest,
  type SessionBootstrapRequest,
} from '@momentum/shared';
import { Router } from 'express';
import { unauthorized } from '../errors/AppError.js';
import { requireFirebaseToken } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validate.js';
import type { IAuditLogRepository, IUserRepository } from '../repositories/types.js';
import type { IFirebaseAccountProvisioner, TokenVerifier } from '../services/firebaseAdmin.js';
import {
  hashPassword,
  hashResetToken,
  signAccessToken,
  verifyPassword,
} from '../services/passwordAuth.js';

export interface AuthRouterDeps {
  tokenVerifier: TokenVerifier;
  userRepo: IUserRepository;
  firebaseProvisioner?: IFirebaseAccountProvisioner;
  auditRepo: IAuditLogRepository;
  jwtSecret: string;
  jwtExpiresInSeconds: number;
}

export function createAuthRouter(deps: AuthRouterDeps): Router {
  const router = Router();
  router.post(
    '/register',
    validateBody(RegisterRequestSchema),
    async (req, res, next) => {
      try {
        const body = req.body as RegisterRequest;
        const passwordHash = await hashPassword(body.password);

        const user = await deps.userRepo.createLocalUser({
          email: body.email,
          displayName: body.displayName,
          passwordHash,
          timezone: body.timezone ?? 'UTC',
          locale: body.locale ?? 'en',
          emailVerified: true,
        });

        const accessToken = signAccessToken(
          {
            sub: user.firebaseUid,
            email: user.email,
            name: user.displayName,
          },
          deps.jwtSecret,
          deps.jwtExpiresInSeconds
        );

        await deps.auditRepo.record({
          actorId: user.id,
          action: 'user.registered_local',
          resourceType: 'user',
          resourceId: user.id,
          requestId: req.requestId,
        });

        const response: LocalAuthResponse = {
          accessToken,
          user,
          isNewUser: true,
        };
        res.status(201).json(response);
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/login',
    validateBody(LoginRequestSchema),
    async (req, res, next) => {
      try {
        const body = req.body as LoginRequest;
        const record = await deps.userRepo.findLocalAuthByEmail(body.email);

        if (!record) {
          throw unauthorized('Incorrect email or password.');
        }

        const valid = await verifyPassword(body.password, record.passwordHash);
        if (!valid) {
          throw unauthorized('Incorrect email or password.');
        }

        let user = record.user;
        if (
          (body.timezone && user.timezone === 'UTC' && body.timezone !== 'UTC') ||
          (body.locale && user.locale !== body.locale)
        ) {
          const updated = await deps.userRepo.updateProfile(user.id, {
            ...(body.timezone ? { timezone: body.timezone } : {}),
            ...(body.locale ? { locale: body.locale } : {}),
          });
          if (updated) {
            user = updated;
          }
        }

        const accessToken = signAccessToken(
          {
            sub: user.firebaseUid,
            email: user.email,
            name: user.displayName,
          },
          deps.jwtSecret,
          deps.jwtExpiresInSeconds
        );

        await deps.auditRepo.record({
          actorId: user.id,
          action: 'user.logged_in_local',
          resourceType: 'user',
          resourceId: user.id,
          requestId: req.requestId,
        });

        const response: LocalAuthResponse = {
          accessToken,
          user,
          isNewUser: false,
        };
        res.status(200).json(response);
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/forgot-password',
    validateBody(ForgotPasswordRequestSchema),
    async (req, res, next) => {
      try {
        const body = req.body as ForgotPasswordRequest;
        const rawToken = crypto.randomBytes(24).toString('hex');
        const tokenHash = hashResetToken(rawToken);
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

        await deps.userRepo.setPasswordResetToken(body.email, tokenHash, expiresAt);

        res.status(200).json({
          message:
            'If an account exists for that email, a password reset request has been recorded.',
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/session',
    requireFirebaseToken(deps.tokenVerifier),
    validateBody(SessionBootstrapRequestSchema),
    async (req, res, next) => {
      try {
        const claims = req.authClaims!;
        const body = req.body as SessionBootstrapRequest;

        const fallbackName =
          claims.name ||
          (claims.email ? claims.email.split('@')[0] : null) ||
          'MOMENTUM Member';

        const { user, isNewUser } = await deps.userRepo.upsertFromFirebase({
          firebaseUid: claims.uid,
          email: claims.email,
          displayName: body.displayName ?? fallbackName,
          timezone: body.timezone ?? 'UTC',
          locale: body.locale ?? 'en',
        });

        await deps.auditRepo.record({
          actorId: user.id,
          action: isNewUser ? 'user.registered' : 'user.session_verified',
          resourceType: 'user',
          resourceId: user.id,
          requestId: req.requestId,
        });

        const response: AuthSessionResponse = { user, isNewUser };
        res.status(isNewUser ? 201 : 200).json(response);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
