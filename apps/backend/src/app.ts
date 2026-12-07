import cors from 'cors';
import express, { type Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { DatabaseCheckState } from './config/database.js';
import type { AppEnv } from './config/env.js';
import type { AppLogger } from './config/logger.js';
import { notFound } from './errors/AppError.js';
import { requireAuthenticatedUser } from './middleware/authenticate.js';
import { createErrorHandler } from './middleware/errorHandler.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import type {
  IAuditLogRepository,
  ICaptureRepository,
  IPendingRegistrationRepository,
  ITaskRepository,
  IUserRepository,
} from './repositories/types.js';
import { createAuthRouter } from './routes/auth.js';
import { createCapturesRouter } from './routes/captures.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { createHealthRouter } from './routes/health.js';
import { createLegalRouter } from './routes/legal.js';
import { createMeRouter } from './routes/me.js';
import { createTasksRouter } from './routes/tasks.js';
import { createUploadsRouter } from './routes/uploads.js';
import type { IAiExtractor } from './services/aiExtractor.js';
import type { IEmailService } from './services/emailService.js';
import type { IFirebaseAccountProvisioner, TokenVerifier } from './services/firebaseAdmin.js';
import type { IStorageService } from './services/s3Storage.js';

export interface AppDependencies {
  env: AppEnv;
  logger: AppLogger;
  tokenVerifier: TokenVerifier;
  isFirebaseConfigured?: boolean;
  firebaseProvisioner?: IFirebaseAccountProvisioner;
  userRepo: IUserRepository;
  pendingRegistrationRepo?: IPendingRegistrationRepository;
  taskRepo: ITaskRepository;
  captureRepo: ICaptureRepository;
  auditRepo: IAuditLogRepository;
  aiExtractor: IAiExtractor;
  emailService?: IEmailService;
  storageService: IStorageService;
  getDatabaseStatus: () => DatabaseCheckState;
  version?: string;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(requestIdMiddleware);
  app.use(
    pinoHttp({
      logger: deps.logger,
      customProps: (req) => ({ requestId: req.requestId }),
      autoLogging: {
        ignore: (req) => req.url === '/api/v1/health',
      },
    })
  );

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || deps.env.corsOrigins.includes(origin) || deps.env.nodeEnv === 'development') {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '256kb' }));

  const generalLimiter = rateLimit({
    windowMs: deps.env.rateLimitWindowMs,
    max: deps.env.rateLimitMaxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please slow down and try again shortly.',
      },
    },
  });

  const authLimiter = rateLimit({
    windowMs: deps.env.rateLimitWindowMs,
    max: deps.env.authRateLimitMaxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts. Please try again later.',
      },
    },
  });

  const aiLimiter = rateLimit({
    windowMs: deps.env.rateLimitWindowMs,
    max: deps.env.aiRateLimitMaxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'AI extraction rate limit reached. Please try again in a few minutes.',
      },
    },
  });

  const otpLimiter = rateLimit({
    windowMs: deps.env.rateLimitWindowMs,
    max: deps.env.otpRateLimitMaxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many verification code requests from this IP. Please try again later.',
      },
    },
  });

  app.use('/api/v1', generalLimiter);

  const authenticate = requireAuthenticatedUser(deps.tokenVerifier, deps.userRepo);

  app.use(
    '/api/v1/health',
    createHealthRouter({
      getDatabaseStatus: deps.getDatabaseStatus,
      tokenVerifier: deps.tokenVerifier,
      isFirebaseConfigured: deps.isFirebaseConfigured ?? deps.tokenVerifier.isConfigured(),
      isAiConfigured: deps.aiExtractor.isConfigured(),
      isStorageConfigured: deps.storageService.isConfigured(),
      version: deps.version ?? '0.1.0',
    })
  );

  app.use(
    '/api/v1/auth',
    authLimiter,
    createAuthRouter({
      tokenVerifier: deps.tokenVerifier,
      userRepo: deps.userRepo,
      pendingRegistrationRepo: deps.pendingRegistrationRepo,
      emailService: deps.emailService,
      firebaseProvisioner: deps.firebaseProvisioner,
      auditRepo: deps.auditRepo,
      jwtSecret: deps.env.jwtSecret,
      otpHmacSecret: deps.env.otpHmacSecret,
      jwtExpiresInSeconds: deps.env.jwtExpiresInSeconds,
      otpRateLimiter: otpLimiter,
    })
  );

  app.use(
    '/api/v1/me',
    createMeRouter({
      authenticate,
      userRepo: deps.userRepo,
      auditRepo: deps.auditRepo,
    })
  );

  app.use(
    '/api/v1/dashboard',
    createDashboardRouter({
      authenticate,
      taskRepo: deps.taskRepo,
    })
  );

  app.use(
    '/api/v1/tasks',
    createTasksRouter({
      authenticate,
      taskRepo: deps.taskRepo,
      auditRepo: deps.auditRepo,
    })
  );

  app.use(
    '/api/v1/uploads',
    createUploadsRouter({
      authenticate,
      storageService: deps.storageService,
      auditRepo: deps.auditRepo,
    })
  );

  app.use(
    '/api/v1/captures',
    aiLimiter,
    createCapturesRouter({
      authenticate,
      captureRepo: deps.captureRepo,
      taskRepo: deps.taskRepo,
      auditRepo: deps.auditRepo,
      aiExtractor: deps.aiExtractor,
      storageService: deps.storageService,
    })
  );

  app.use(
    '/',
    createLegalRouter({
      userRepo: deps.userRepo,
      auditRepo: deps.auditRepo,
    })
  );

  app.use((_req, _res, next) => {
    next(notFound('Endpoint not found'));
  });

  app.use(createErrorHandler(deps.logger));

  return app;
}

