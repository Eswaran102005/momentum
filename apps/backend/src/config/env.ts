import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGINS: z.string().default('http://localhost:8081,http://localhost:5173'),
  CLIENT_URL: z.string().optional().default(''),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required').default('mongodb://127.0.0.1:27017/momentum'),
  FIREBASE_PROJECT_ID: z.string().optional().default(''),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().optional().default(''),
  JWT_SECRET: z
    .string()
    .optional()
    .default('momentum-dev-only-jwt-secret-change-before-production-32chars'),
  JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().min(300).default(60 * 60 * 24 * 7),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).default(300),
  AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).default(40),
  OTP_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).default(15),
  AI_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).default(30),
  OTP_HMAC_SECRET: z.string().optional().default(''),
  EMAIL_PROVIDER: z.enum(['smtp', 'auto', 'disabled']).default('smtp'),
  EMAIL_FROM: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default(''),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z
    .enum(['true', 'false', '1', '0', ''])
    .optional()
    .default('false'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().optional().default('gemini-2.5-flash'),
  S3_BUCKET: z.string().optional().default(''),
  S3_REGION: z.string().optional().default('us-east-1'),
  S3_ENDPOINT: z.string().optional().default(''),
  S3_ACCESS_KEY_ID: z.string().optional().default(''),
  S3_SECRET_ACCESS_KEY: z.string().optional().default(''),
});

export interface AppEnv {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  corsOrigins: string[];
  clientUrl: string;
  mongodbUri: string;
  firebaseProjectId: string;
  firebaseServiceAccountJson: string;
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  authRateLimitMaxRequests: number;
  otpRateLimitMaxRequests: number;
  aiRateLimitMaxRequests: number;
  otpHmacSecret: string;
  emailProvider: 'smtp' | 'auto' | 'disabled';
  emailFrom: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPass: string;
  geminiApiKey: string;
  geminiModel: string;
  s3Bucket: string;
  s3Region: string;
  s3Endpoint: string;
  s3AccessKeyId: string;
  s3SecretAccessKey: string;
}

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = EnvSchema.parse(raw);

  if (parsed.NODE_ENV === 'production' && parsed.JWT_SECRET.startsWith('momentum-dev-only')) {
    throw new Error('JWT_SECRET must be explicitly set to a strong secret in production');
  }

  const clientUrl = parsed.CLIENT_URL.trim();
  const baseOrigins = parsed.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const corsOrigins =
    clientUrl && !baseOrigins.includes(clientUrl)
      ? [...baseOrigins, clientUrl]
      : baseOrigins;

  return {
    nodeEnv: parsed.NODE_ENV,
    port: parsed.PORT,
    logLevel: parsed.LOG_LEVEL,
    corsOrigins,
    clientUrl,
    mongodbUri: parsed.MONGODB_URI,
    firebaseProjectId: parsed.FIREBASE_PROJECT_ID.trim(),
    firebaseServiceAccountJson: parsed.FIREBASE_SERVICE_ACCOUNT_JSON.trim(),
    jwtSecret: parsed.JWT_SECRET,
    jwtExpiresInSeconds: parsed.JWT_EXPIRES_IN_SECONDS,
    rateLimitWindowMs: parsed.RATE_LIMIT_WINDOW_MS,
    rateLimitMaxRequests: parsed.RATE_LIMIT_MAX_REQUESTS,
    authRateLimitMaxRequests: parsed.AUTH_RATE_LIMIT_MAX_REQUESTS,
    otpRateLimitMaxRequests: parsed.OTP_RATE_LIMIT_MAX_REQUESTS,
    aiRateLimitMaxRequests: parsed.AI_RATE_LIMIT_MAX_REQUESTS,
    otpHmacSecret: parsed.OTP_HMAC_SECRET.trim() || parsed.JWT_SECRET,
    emailProvider: parsed.EMAIL_PROVIDER,
    emailFrom: parsed.EMAIL_FROM.trim() || parsed.SMTP_FROM.trim(),
    smtpHost: parsed.SMTP_HOST.trim(),
    smtpPort: parsed.SMTP_PORT,
    smtpSecure: parsed.SMTP_SECURE === 'true' || parsed.SMTP_SECURE === '1',
    smtpUser: parsed.SMTP_USER.trim(),
    smtpPass: parsed.SMTP_PASS.trim(),
    geminiApiKey: parsed.GEMINI_API_KEY.trim(),
    geminiModel: parsed.GEMINI_MODEL.trim() || 'gemini-2.5-flash',
    s3Bucket: parsed.S3_BUCKET.trim(),
    s3Region: parsed.S3_REGION.trim() || 'us-east-1',
    s3Endpoint: parsed.S3_ENDPOINT.trim(),
    s3AccessKeyId: parsed.S3_ACCESS_KEY_ID.trim(),
    s3SecretAccessKey: parsed.S3_SECRET_ACCESS_KEY.trim(),
  };
}

