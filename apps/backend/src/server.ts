import path from 'node:path';
import 'dotenv/config';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase, getDatabaseStatus } from './config/database.js';
import { loadEnv } from './config/env.js';
import { createLogger } from './config/logger.js';
import {
  MongoAuditLogRepository,
  MongoCaptureRepository,
  MongoPendingRegistrationRepository,
  MongoTaskRepository,
  MongoUserRepository,
} from './repositories/mongoRepositories.js';
import { GeminiAiExtractor } from './services/aiExtractor.js';
import { TransactionalEmailService } from './services/emailService.js';
import { CompositeTokenVerifier, FirebaseTokenVerifier } from './services/firebaseAdmin.js';
import { LocalDiskStorageService, S3StorageService } from './services/s3Storage.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const logger = createLogger(env.logLevel);

  const firebaseVerifier = new FirebaseTokenVerifier(env, logger);
  const tokenVerifier = new CompositeTokenVerifier(firebaseVerifier, env.jwtSecret);
  const userRepo = new MongoUserRepository();
  const pendingRegistrationRepo = new MongoPendingRegistrationRepository();
  const taskRepo = new MongoTaskRepository();
  const captureRepo = new MongoCaptureRepository();
  const auditRepo = new MongoAuditLogRepository();
  const emailService = new TransactionalEmailService(env, logger);

  if (emailService.isConfigured()) {
    void emailService
      .verifyConnection()
      .then(() => {
        logger.info({ host: env.smtpHost, port: env.smtpPort }, 'SMTP email transport verified');
      })
      .catch((err) => {
        logger.warn({ err }, 'SMTP email transport could not be verified at startup');
      });
  } else {
    logger.warn('SMTP email transport is not configured; email OTP delivery will return 503');
  }
  const s3Storage = new S3StorageService(env);
  const storageService = s3Storage.isConfigured()
    ? s3Storage
    : new LocalDiskStorageService(path.resolve('uploads'), env.jwtSecret);

  if (!s3Storage.isConfigured()) {
    logger.info('S3 not configured; using LocalDiskStorageService at apps/backend/uploads');
  }

  const aiExtractor = new GeminiAiExtractor(env, storageService, logger);

  const attemptConnect = async () => {
    try {
      await connectDatabase(env.mongodbUri, logger);
    } catch (err) {
      logger.error(
        { err },
        'MongoDB connection failed. Retrying in 5 seconds while server stays up in degraded state.'
      );
      setTimeout(() => {
        void attemptConnect();
      }, 5000).unref();
    }
  };

  void attemptConnect();

  const app = createApp({
    env,
    logger,
    tokenVerifier,
    isFirebaseConfigured: firebaseVerifier.isConfigured(),
    firebaseProvisioner: firebaseVerifier,
    userRepo,
    pendingRegistrationRepo,
    taskRepo,
    captureRepo,
    auditRepo,
    aiExtractor,
    emailService,
    storageService,
    getDatabaseStatus,
  });

  const server = app.listen(env.port, () => {
    logger.info({ port: env.port, nodeEnv: env.nodeEnv }, 'MOMENTUM backend listening');
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down MOMENTUM backend');
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void main();

