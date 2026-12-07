import type { HealthStatus } from '@momentum/shared';
import { Router } from 'express';
import type { DatabaseCheckState } from '../config/database.js';
import type { TokenVerifier } from '../services/firebaseAdmin.js';

export interface HealthRouterDeps {
  getDatabaseStatus: () => DatabaseCheckState;
  tokenVerifier: TokenVerifier;
  isFirebaseConfigured?: boolean;
  isAiConfigured?: boolean;
  isStorageConfigured?: boolean;
  version: string;
}

export function createHealthRouter(deps: HealthRouterDeps): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const body: HealthStatus = {
      status: 'ok',
      service: 'momentum-backend',
      version: deps.version,
      timestamp: new Date().toISOString(),
    };
    res.status(200).json(body);
  });

  router.get('/ready', (_req, res) => {
    const dbState = deps.getDatabaseStatus();
    const authConfigured = deps.tokenVerifier.isConfigured();
    const firebaseState = deps.isFirebaseConfigured ? 'configured' : 'unconfigured';
    const isHealthy = dbState === 'connected' && authConfigured;

    const body: HealthStatus = {
      status: isHealthy ? 'ok' : 'degraded',
      service: 'momentum-backend',
      version: deps.version,
      timestamp: new Date().toISOString(),
      checks: {
        database: dbState,
        firebaseAuth: firebaseState,
        authMode: deps.isFirebaseConfigured ? 'hybrid' : 'local',
        aiExtractor: deps.isAiConfigured ? 'configured' : 'unconfigured',
        objectStorage: deps.isStorageConfigured ? 'configured' : 'unconfigured',
      },
    };

    res.status(isHealthy ? 200 : 503).json(body);
  });

  return router;
}

