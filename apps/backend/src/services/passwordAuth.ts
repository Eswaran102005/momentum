import crypto from 'node:crypto';
import { unauthorized } from '../errors/AppError.js';

const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(`scrypt$${salt}$${derivedKey.toString('hex')}`);
    });
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const parts = storedHash.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      resolve(false);
      return;
    }
    const [, salt, hexDigest] = parts;
    if (!salt || !hexDigest) {
      resolve(false);
      return;
    }

    const expected = Buffer.from(hexDigest, 'hex');
    crypto.scrypt(password, salt, expected.length, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      if (derivedKey.length !== expected.length) {
        resolve(false);
        return;
      }
      resolve(crypto.timingSafeEqual(derivedKey, expected));
    });
  });
}

export function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateNumericOtp(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function hashOtpCode(
  email: string,
  otpCode: string,
  salt: string,
  secret: string
): string {
  const normalizedEmail = email.trim().toLowerCase();
  return crypto
    .createHmac('sha256', secret)
    .update(`${salt}:${normalizedEmail}:${otpCode}`)
    .digest('hex');
}

export function verifyOtpHash(
  email: string,
  otpCode: string,
  salt: string,
  storedHash: string,
  secret: string
): boolean {
  const candidateHex = hashOtpCode(email, otpCode, salt, secret);
  const candidate = Buffer.from(candidateHex, 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  if (candidate.length !== expected.length || candidate.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(candidate, expected);
}

export interface LocalJwtClaims {
  sub: string;
  email: string | null;
  name: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function signAccessToken(
  payload: { sub: string; email: string | null; name: string },
  secret: string,
  ttlSeconds: number
): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const claims: LocalJwtClaims = {
    sub: payload.sub,
    email: payload.email,
    name: payload.name,
    iat: now,
    exp: now + ttlSeconds,
  };
  const body = base64UrlEncode(JSON.stringify(claims));
  const signingInput = `${header}.${body}`;
  const signature = crypto.createHmac('sha256', secret).update(signingInput).digest('base64url');
  return `${signingInput}.${signature}`;
}

export function verifyAccessToken(token: string, secret: string): LocalJwtClaims {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw unauthorized('Invalid authentication token');
  }

  const [headerPart, payloadPart, signaturePart] = parts;
  if (!headerPart || !payloadPart || !signaturePart) {
    throw unauthorized('Invalid authentication token');
  }

  const signingInput = `${headerPart}.${payloadPart}`;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64url');

  const sigBuf = Buffer.from(signaturePart);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    throw unauthorized('Invalid or tampered authentication token');
  }

  let claims: LocalJwtClaims;
  try {
    claims = JSON.parse(base64UrlDecode(payloadPart)) as LocalJwtClaims;
  } catch {
    throw unauthorized('Malformed authentication token');
  }

  const now = Math.floor(Date.now() / 1000);
  if (!claims.sub || typeof claims.exp !== 'number' || claims.exp <= now) {
    throw unauthorized('Authentication token expired');
  }

  return claims;
}

