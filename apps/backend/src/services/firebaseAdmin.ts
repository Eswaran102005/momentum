import { cert, getApps, initializeApp, type App, type ServiceAccount } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import type { AppEnv } from '../config/env.js';
import type { AppLogger } from '../config/logger.js';
import { serviceUnavailable, unauthorized } from '../errors/AppError.js';
import { verifyAccessToken } from './passwordAuth.js';

export interface VerifiedTokenClaims {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
}

export interface TokenVerifier {
  isConfigured(): boolean;
  verifyIdToken(idToken: string): Promise<VerifiedTokenClaims>;
}

export interface IFirebaseAccountProvisioner {
  isConfigured(): boolean;
  findUserByEmail(email: string): Promise<{ uid: string } | null>;
  createVerifiedUser(input: {
    email: string;
    displayName: string;
    password?: string;
  }): Promise<{ uid: string; customToken: string }>;
  deleteUser(uid: string): Promise<void>;
}

export class FirebaseTokenVerifier implements TokenVerifier, IFirebaseAccountProvisioner {
  private readonly auth: Auth | null = null;

  constructor(env: Pick<AppEnv, 'firebaseProjectId' | 'firebaseServiceAccountJson'>, logger: AppLogger) {
    const existingApp = getApps()[0];
    if (existingApp) {
      this.auth = getAuth(existingApp);
      return;
    }

    const app = this.initializeFirebaseApp(env, logger);
    if (app) {
      this.auth = getAuth(app);
    }
  }

  private initializeFirebaseApp(
    env: Pick<AppEnv, 'firebaseProjectId' | 'firebaseServiceAccountJson'>,
    logger: AppLogger
  ): App | null {
    if (env.firebaseServiceAccountJson) {
      try {
        const parsed = JSON.parse(env.firebaseServiceAccountJson) as ServiceAccount;
        logger.info('Initializing Firebase Admin with service account JSON');
        return initializeApp({
          credential: cert(parsed),
        });
      } catch (err) {
        logger.error({ err }, 'Invalid FIREBASE_SERVICE_ACCOUNT_JSON configuration');
        return null;
      }
    }

    if (env.firebaseProjectId) {
      logger.info(
        { projectId: env.firebaseProjectId },
        'Initializing Firebase Admin with project ID and Application Default Credentials'
      );
      return initializeApp({
        projectId: env.firebaseProjectId,
      });
    }

    logger.info(
      'Firebase Admin is not configured; using MongoDB local JWT authentication mode.'
    );
    return null;
  }

  isConfigured(): boolean {
    return this.auth !== null;
  }

  async verifyIdToken(idToken: string): Promise<VerifiedTokenClaims> {
    if (!this.auth) {
      throw serviceUnavailable(
        'Firebase authentication verification is not configured on this server.'
      );
    }

    try {
      const decoded = await this.auth.verifyIdToken(idToken, true);
      return {
        uid: decoded.uid,
        email: typeof decoded.email === 'string' ? decoded.email : null,
        emailVerified: Boolean(decoded.email_verified),
        name: typeof decoded.name === 'string' ? decoded.name : null,
      };
    } catch {
      throw unauthorized('Invalid or expired authentication token');
    }
  }

  async findUserByEmail(email: string): Promise<{ uid: string } | null> {
    if (!this.auth) return null;
    try {
      const record = await this.auth.getUserByEmail(email.trim().toLowerCase());
      return { uid: record.uid };
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      if (code === 'auth/user-not-found') {
        return null;
      }
      throw serviceUnavailable('Unable to verify Firebase Authentication user state.');
    }
  }

  async createVerifiedUser(input: {
    email: string;
    displayName: string;
    password?: string;
  }): Promise<{ uid: string; customToken: string }> {
    if (!this.auth) {
      throw serviceUnavailable('Firebase Admin is not configured on this server.');
    }
    const created = await this.auth.createUser({
      email: input.email.trim().toLowerCase(),
      displayName: input.displayName,
      emailVerified: true,
      ...(input.password ? { password: input.password } : {}),
    });
    const customToken = await this.auth.createCustomToken(created.uid);
    return { uid: created.uid, customToken };
  }

  async deleteUser(uid: string): Promise<void> {
    if (!this.auth) return;
    await this.auth.deleteUser(uid);
  }
}

export class CompositeTokenVerifier implements TokenVerifier {
  constructor(
    private readonly firebaseVerifier: TokenVerifier,
    private readonly jwtSecret: string
  ) {}

  isConfigured(): boolean {
    return this.firebaseVerifier.isConfigured() || Boolean(this.jwtSecret);
  }

  isFirebaseConfigured(): boolean {
    return this.firebaseVerifier.isConfigured();
  }

  async verifyIdToken(idToken: string): Promise<VerifiedTokenClaims> {
    const alg = readJwtAlgorithm(idToken);
    if (alg === 'HS256') {
      const claims = verifyAccessToken(idToken, this.jwtSecret);
      return {
        uid: claims.sub,
        email: claims.email,
        emailVerified: true,
        name: claims.name,
      };
    }

    return this.firebaseVerifier.verifyIdToken(idToken);
  }
}

function readJwtAlgorithm(token: string): string | null {
  const headerPart = token.split('.')[0];
  if (!headerPart) return null;
  try {
    const parsed = JSON.parse(Buffer.from(headerPart, 'base64url').toString('utf8')) as {
      alg?: unknown;
    };
    return typeof parsed.alg === 'string' ? parsed.alg : null;
  } catch {
    return null;
  }
}

