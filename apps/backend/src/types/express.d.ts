import type { UserProfile } from '@momentum/shared';
import type { VerifiedTokenClaims } from '../services/firebaseAdmin.js';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      authClaims?: VerifiedTokenClaims;
      currentUser?: UserProfile;
    }
  }
}

export {};

