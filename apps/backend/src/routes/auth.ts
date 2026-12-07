import crypto from 'node:crypto';
import {
  CompleteRegistrationSchema,
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  maskEmailAddress,
  OTP_EXPIRY_SECONDS,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_RESENDS,
  OTP_RESEND_COOLDOWN_SECONDS,
  RegisterRequestSchema,
  RequestRegistrationOtpSchema,
  ResendRegistrationOtpSchema,
  SessionBootstrapRequestSchema,
  VerifyRegistrationOtpSchema,
  type AuthSessionResponse,
  type CompleteRegistrationRequest,
  type ForgotPasswordRequest,
  type LocalAuthResponse,
  type LoginRequest,
  type RegisterRequest,
  type RequestRegistrationOtpRequest,
  type RequestRegistrationOtpResponse,
  type ResendRegistrationOtpRequest,
  type SessionBootstrapRequest,
  type UserProfile,
  type VerifyRegistrationOtpRequest,
  type VerifyRegistrationOtpResponse,
} from '@momentum/shared';
import { Router, type RequestHandler } from 'express';
import { AppError, badRequest, conflict, serviceUnavailable, unauthorized } from '../errors/AppError.js';
import { requireFirebaseToken } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validate.js';
import type {
  IAuditLogRepository,
  IPendingRegistrationRepository,
  IUserRepository,
} from '../repositories/types.js';
import type { IEmailService } from '../services/emailService.js';
import { buildRegistrationOtpEmail } from '../services/emailTemplates.js';
import type { IFirebaseAccountProvisioner, TokenVerifier } from '../services/firebaseAdmin.js';
import {
  generateNumericOtp,
  generateOpaqueToken,
  hashOtpCode,
  hashPassword,
  hashResetToken,
  signAccessToken,
  verifyOtpHash,
  verifyPassword,
} from '../services/passwordAuth.js';

export interface AuthRouterDeps {
  tokenVerifier: TokenVerifier;
  userRepo: IUserRepository;
  pendingRegistrationRepo?: IPendingRegistrationRepository;
  emailService?: IEmailService;
  firebaseProvisioner?: IFirebaseAccountProvisioner;
  auditRepo: IAuditLogRepository;
  jwtSecret: string;
  otpHmacSecret?: string;
  jwtExpiresInSeconds: number;
  otpRateLimiter?: RequestHandler;
}

export function createAuthRouter(deps: AuthRouterDeps): Router {
  const router = Router();
  const otpSecret = deps.otpHmacSecret || deps.jwtSecret;
  const otpRateLimit: RequestHandler = deps.otpRateLimiter ?? ((_req, _res, next) => next());

  const ensureOtpInfra = (): {
    pendingRepo: IPendingRegistrationRepository;
    emailService: IEmailService;
  } => {
    if (!deps.pendingRegistrationRepo || !deps.emailService) {
      throw serviceUnavailable('Email OTP registration is not configured on this server.');
    }
    return {
      pendingRepo: deps.pendingRegistrationRepo,
      emailService: deps.emailService,
    };
  };

  router.post(
    '/register/request-otp',
    otpRateLimit,
    validateBody(RequestRegistrationOtpSchema),
    async (req, res, next) => {
      try {
        const { pendingRepo, emailService } = ensureOtpInfra();
        const body = req.body as RequestRegistrationOtpRequest;
        const normalizedEmail = body.email.trim().toLowerCase();

        const existingUser = await deps.userRepo.findByEmail(normalizedEmail);
        if (existingUser) {
          throw conflict(
            'Unable to complete registration for this email address. Please sign in or reset your password.'
          );
        }

        if (deps.firebaseProvisioner?.isConfigured()) {
          const fbExisting = await deps.firebaseProvisioner.findUserByEmail(normalizedEmail);
          if (fbExisting) {
            throw conflict(
              'Unable to complete registration for this email address. Please sign in or reset your password.'
            );
          }
        }

        const nowMs = Date.now();
        const existingPending = await pendingRepo.findByEmail(normalizedEmail);
        if (existingPending && existingPending.cleanupAt.getTime() > nowMs) {
          const cooldownRemaining = Math.ceil(
            (existingPending.resendAvailableAt.getTime() - nowMs) / 1000
          );
          if (cooldownRemaining > 0) {
            throw new AppError(
              429,
              'RATE_LIMITED',
              `Please wait ${cooldownRemaining} seconds before requesting another verification code.`
            );
          }
          if (existingPending.resendCount >= OTP_MAX_RESENDS) {
            throw new AppError(
              429,
              'RATE_LIMITED',
              'Too many verification code requests for this email. Please try again later.'
            );
          }
        }

        const otp = generateNumericOtp();
        const otpSalt = crypto.randomBytes(16).toString('hex');
        const otpHash = hashOtpCode(normalizedEmail, otp, otpSalt, otpSecret);
        const passwordHash = await hashPassword(body.password);

        const expiresAt = new Date(nowMs + OTP_EXPIRY_SECONDS * 1000);
        const resendAvailableAt = new Date(nowMs + OTP_RESEND_COOLDOWN_SECONDS * 1000);
        const cleanupAt = new Date(nowMs + 60 * 60 * 1000);
        const nextResendCount =
          existingPending && existingPending.cleanupAt.getTime() > nowMs
            ? existingPending.resendCount + 1
            : 0;

        await pendingRepo.upsertPending({
          email: normalizedEmail,
          fullName: body.fullName.trim(),
          passwordHash,
          otpHash,
          otpSalt,
          expiresAt,
          resendAvailableAt,
          resendCount: nextResendCount,
          timezone: body.timezone ?? 'UTC',
          locale: body.locale ?? 'en',
          cleanupAt,
        });

        const template = buildRegistrationOtpEmail({
          fullName: body.fullName.trim(),
          otpCode: otp,
          expiresInMinutes: 5,
        });

        try {
          await emailService.sendEmail({
            to: normalizedEmail,
            subject: template.subject,
            html: template.html,
            text: template.text,
          });
        } catch (err) {
          await pendingRepo.clearResendCooldown(normalizedEmail);
          throw err;
        }

        await deps.auditRepo.record({
          actorId: `pending:${hashResetToken(normalizedEmail).slice(0, 16)}`,
          action: 'user.registration_otp_sent',
          resourceType: 'pending_registration',
          resourceId: hashResetToken(normalizedEmail).slice(0, 24),
          requestId: req.requestId,
        });

        const response: RequestRegistrationOtpResponse = {
          maskedEmail: maskEmailAddress(normalizedEmail),
          expiresAt: expiresAt.toISOString(),
          expiresInSeconds: OTP_EXPIRY_SECONDS,
          cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        };
        res.status(200).json(response);
      } catch (err) {
        next(err);
      }
    }
  );

  const handleResendOtp: RequestHandler = async (req, res, next) => {
    try {
      const { pendingRepo, emailService } = ensureOtpInfra();
      const body = req.body as ResendRegistrationOtpRequest;
      const normalizedEmail = body.email.trim().toLowerCase();

      const existingUser = await deps.userRepo.findByEmail(normalizedEmail);
      if (existingUser) {
        await pendingRepo.deleteByEmail(normalizedEmail);
        throw conflict(
          'Unable to resend verification code for this email address. Please sign in.'
        );
      }

      const pending = await pendingRepo.findByEmail(normalizedEmail);
      if (!pending) {
        throw badRequest('No pending registration found for this email. Please start again.');
      }

      const nowMs = Date.now();
      const cooldownRemaining = Math.ceil((pending.resendAvailableAt.getTime() - nowMs) / 1000);
      if (cooldownRemaining > 0) {
        throw new AppError(
          429,
          'RATE_LIMITED',
          `Please wait ${cooldownRemaining} seconds before requesting a new verification code.`
        );
      }

      if (pending.resendCount >= OTP_MAX_RESENDS) {
        throw new AppError(
          429,
          'RATE_LIMITED',
          'Maximum verification code resend limit reached. Please try again later.'
        );
      }

      const otp = generateNumericOtp();
      const otpSalt = crypto.randomBytes(16).toString('hex');
      const otpHash = hashOtpCode(normalizedEmail, otp, otpSalt, otpSecret);

      const expiresAt = new Date(nowMs + OTP_EXPIRY_SECONDS * 1000);
      const resendAvailableAt = new Date(nowMs + OTP_RESEND_COOLDOWN_SECONDS * 1000);
      const cleanupAt = new Date(nowMs + 60 * 60 * 1000);

      await pendingRepo.upsertPending({
        email: normalizedEmail,
        fullName: pending.fullName,
        passwordHash: pending.passwordHash,
        otpHash,
        otpSalt,
        expiresAt,
        resendAvailableAt,
        resendCount: pending.resendCount + 1,
        timezone: pending.timezone,
        locale: pending.locale,
        cleanupAt,
      });

      const template = buildRegistrationOtpEmail({
        fullName: pending.fullName,
        otpCode: otp,
        expiresInMinutes: 5,
      });

      try {
        await emailService.sendEmail({
          to: normalizedEmail,
          subject: template.subject,
          html: template.html,
          text: template.text,
        });
      } catch (err) {
        await pendingRepo.clearResendCooldown(normalizedEmail);
        throw err;
      }

      await deps.auditRepo.record({
        actorId: `pending:${hashResetToken(normalizedEmail).slice(0, 16)}`,
        action: 'user.registration_otp_resent',
        resourceType: 'pending_registration',
        resourceId: hashResetToken(normalizedEmail).slice(0, 24),
        requestId: req.requestId,
      });

      const response: RequestRegistrationOtpResponse = {
        maskedEmail: maskEmailAddress(normalizedEmail),
        expiresAt: expiresAt.toISOString(),
        expiresInSeconds: OTP_EXPIRY_SECONDS,
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      };
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  };

  router.post(
    '/resend-otp',
    otpRateLimit,
    validateBody(ResendRegistrationOtpSchema),
    handleResendOtp
  );

  router.post(
    '/register/resend-otp',
    otpRateLimit,
    validateBody(ResendRegistrationOtpSchema),
    handleResendOtp
  );

  router.post(
    '/register/verify-otp',
    otpRateLimit,
    validateBody(VerifyRegistrationOtpSchema),
    async (req, res, next) => {
      try {
        const { pendingRepo } = ensureOtpInfra();
        const body = req.body as VerifyRegistrationOtpRequest;
        const normalizedEmail = body.email.trim().toLowerCase();

        const pending = await pendingRepo.findByEmail(normalizedEmail);
        if (!pending) {
          throw badRequest('No pending verification found for this email. Please register again.');
        }

        if (pending.verificationStatus === 'locked' || pending.attempts >= OTP_MAX_ATTEMPTS) {
          throw new AppError(
            429,
            'RATE_LIMITED',
            'Too many incorrect verification attempts. Please request a new verification code.'
          );
        }

        if (pending.verificationStatus === 'verified') {
          throw badRequest('Verification code has already been used. Please continue setup.');
        }

        const nowMs = Date.now();
        if (
          pending.verificationStatus === 'expired' ||
          pending.expiresAt.getTime() <= nowMs ||
          !pending.otpHash ||
          !pending.otpSalt
        ) {
          if (pending.verificationStatus !== 'expired') {
            await pendingRepo.markExpired(normalizedEmail);
          }
          throw badRequest('Your verification code has expired');
        }

        const validOtp = verifyOtpHash(
          normalizedEmail,
          body.otp,
          pending.otpSalt,
          pending.otpHash,
          otpSecret
        );

        if (!validOtp) {
          const nextAttempts = pending.attempts + 1;
          const locked = nextAttempts >= OTP_MAX_ATTEMPTS;
          await pendingRepo.incrementAttempts(normalizedEmail, locked);

          if (locked) {
            throw new AppError(
              429,
              'RATE_LIMITED',
              'Too many incorrect verification attempts. Please request a new verification code.'
            );
          }

          const remaining = OTP_MAX_ATTEMPTS - nextAttempts;
          throw badRequest(
            `Incorrect verification code. ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} remaining.`
          );
        }

        const verificationToken = generateOpaqueToken(32);
        const verificationTokenHash = hashResetToken(verificationToken);
        const verificationTokenExpiresAt = new Date(nowMs + 10 * 60 * 1000);
        const cleanupAt = new Date(nowMs + 15 * 60 * 1000);

        await pendingRepo.markVerified(normalizedEmail, {
          verificationTokenHash,
          verificationTokenExpiresAt,
          cleanupAt,
        });

        await deps.auditRepo.record({
          actorId: `pending:${hashResetToken(normalizedEmail).slice(0, 16)}`,
          action: 'user.registration_otp_verified',
          resourceType: 'pending_registration',
          resourceId: hashResetToken(normalizedEmail).slice(0, 24),
          requestId: req.requestId,
        });

        const response: VerifyRegistrationOtpResponse = {
          verificationToken,
          expiresAt: verificationTokenExpiresAt.toISOString(),
          maskedEmail: maskEmailAddress(normalizedEmail),
        };
        res.status(200).json(response);
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/register/complete',
    validateBody(CompleteRegistrationSchema),
    async (req, res, next) => {
      try {
        const { pendingRepo } = ensureOtpInfra();
        const body = req.body as CompleteRegistrationRequest;
        const tokenHash = hashResetToken(body.verificationToken);

        const pending = await pendingRepo.findByVerificationTokenHash(tokenHash);
        if (
          !pending ||
          pending.verificationStatus !== 'verified' ||
          !pending.verificationTokenExpiresAt ||
          pending.verificationTokenExpiresAt.getTime() <= Date.now()
        ) {
          throw unauthorized(
            'Verification token is invalid or has expired. Please restart registration.'
          );
        }

        if (body.password) {
          const matchesPending = await verifyPassword(body.password, pending.passwordHash);
          if (!matchesPending) {
            throw unauthorized('Registration credentials do not match.');
          }
        }

        const existingUser = await deps.userRepo.findByEmail(pending.email);
        if (existingUser) {
          await pendingRepo.deleteByEmail(pending.email);
          throw conflict('An account with this email already exists.');
        }

        let user: UserProfile;
        let customToken: string | undefined;
        const timezone = body.timezone ?? pending.timezone ?? 'UTC';
        const locale = body.locale ?? pending.locale ?? 'en';

        if (deps.firebaseProvisioner?.isConfigured()) {
          const fbExisting = await deps.firebaseProvisioner.findUserByEmail(pending.email);
          if (fbExisting) {
            await pendingRepo.deleteByEmail(pending.email);
            throw conflict('An account with this email already exists.');
          }

          const createdFb = await deps.firebaseProvisioner.createVerifiedUser({
            email: pending.email,
            displayName: pending.fullName,
            ...(body.password ? { password: body.password } : {}),
          });

          try {
            user = await deps.userRepo.createLocalUser({
              email: pending.email,
              displayName: pending.fullName,
              passwordHash: pending.passwordHash,
              timezone,
              locale,
              emailVerified: true,
              firebaseUid: createdFb.uid,
              authProvider: 'firebase',
            });
            customToken = createdFb.customToken;
          } catch (mongoErr) {
            await deps.firebaseProvisioner.deleteUser(createdFb.uid).catch(() => undefined);
            throw mongoErr;
          }
        } else {
          user = await deps.userRepo.createLocalUser({
            email: pending.email,
            displayName: pending.fullName,
            passwordHash: pending.passwordHash,
            timezone,
            locale,
            emailVerified: true,
            authProvider: 'local',
          });
        }

        await pendingRepo.deleteByEmail(pending.email);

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
          action: 'user.registered_verified',
          resourceType: 'user',
          resourceId: user.id,
          requestId: req.requestId,
        });

        const response: LocalAuthResponse = {
          accessToken,
          ...(customToken ? { customToken } : {}),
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
