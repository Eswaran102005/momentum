import { z } from 'zod';

export const ThemePreferenceSchema = z.enum(['system', 'light', 'dark']);
export type ThemePreference = z.infer<typeof ThemePreferenceSchema>;

export const SubscriptionTierSchema = z.enum(['free', 'pro']);
export type SubscriptionTier = z.infer<typeof SubscriptionTierSchema>;

export const NotificationPreferencesSchema = z.object({
  pushEnabled: z.boolean(),
  dailyDigestEnabled: z.boolean(),
  dailyDigestHour: z.number().int().min(0).max(23),
  quietHoursEnabled: z.boolean(),
  quietHoursStartHour: z.number().int().min(0).max(23),
  quietHoursEndHour: z.number().int().min(0).max(23),
});

export type NotificationPreferences = z.infer<typeof NotificationPreferencesSchema>;

export const PASSWORD_POLICY = {
  minLength: 8,
  maxLength: 128,
  requireUppercase: true,
  requireLowercase: true,
  requireNumber: true,
  requireSymbol: false,
} as const;

export const OTP_EXPIRY_SECONDS = 300; // 5 minutes
export const OTP_RESEND_COOLDOWN_SECONDS = 30;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_MAX_RESENDS = 5;

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Too weak' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  meetsPolicy: boolean;
  checks: {
    minLength: boolean;
    uppercase: boolean;
    lowercase: boolean;
    number: boolean;
    symbol: boolean;
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= PASSWORD_POLICY.minLength && password.length <= PASSWORD_POLICY.maxLength,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  };

  const meetsPolicy =
    checks.minLength &&
    (!PASSWORD_POLICY.requireUppercase || checks.uppercase) &&
    (!PASSWORD_POLICY.requireLowercase || checks.lowercase) &&
    (!PASSWORD_POLICY.requireNumber || checks.number) &&
    (!PASSWORD_POLICY.requireSymbol || checks.symbol);

  if (!password) {
    return { score: 0, label: 'Too weak', meetsPolicy: false, checks };
  }

  let points = 0;
  if (checks.minLength) points += 1;
  if (checks.uppercase && checks.lowercase) points += 1;
  if (checks.number) points += 1;
  if (checks.symbol || password.length >= 12) points += 1;

  const labels: PasswordStrengthResult['label'][] = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'];
  const clampedScore = Math.min(4, Math.max(0, points)) as 0 | 1 | 2 | 3 | 4;
  return {
    score: clampedScore,
    label: labels[clampedScore] ?? 'Weak',
    meetsPolicy,
    checks,
  };
}

export function maskEmailAddress(email: string): string {
  const normalized = email.trim().toLowerCase();
  const [local, domain] = normalized.split('@');
  if (!local || !domain) return '***';
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export const PasswordSchema = z
  .string()
  .min(PASSWORD_POLICY.minLength, `Password must be at least ${PASSWORD_POLICY.minLength} characters`)
  .max(PASSWORD_POLICY.maxLength, `Password must be at most ${PASSWORD_POLICY.maxLength} characters`)
  .refine((val) => !PASSWORD_POLICY.requireUppercase || /[A-Z]/.test(val), {
    message: 'Include at least one uppercase letter',
  })
  .refine((val) => !PASSWORD_POLICY.requireLowercase || /[a-z]/.test(val), {
    message: 'Include at least one lowercase letter',
  })
  .refine((val) => !PASSWORD_POLICY.requireNumber || /[0-9]/.test(val), {
    message: 'Include at least one number',
  })
  .refine((val) => !PASSWORD_POLICY.requireSymbol || /[^A-Za-z0-9]/.test(val), {
    message: 'Include at least one special character',
  });

export const UserProfileSchema = z.object({
  id: z.string(),
  firebaseUid: z.string(),
  email: z.string().email().nullable(),
  emailVerified: z.boolean().default(false),
  displayName: z.string().min(1).max(80),
  timezone: z.string().min(1).max(64),
  locale: z.string().min(2).max(16),
  themePreference: ThemePreferenceSchema,
  onboardingCompleted: z.boolean(),
  aiConsentAcceptedAt: z.string().datetime().nullable(),
  subscriptionTier: SubscriptionTierSchema,
  notificationPreferences: NotificationPreferencesSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type UserProfile = z.infer<typeof UserProfileSchema>;

export const SessionBootstrapRequestSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  locale: z.string().trim().min(2).max(16).optional(),
});

export type SessionBootstrapRequest = z.infer<typeof SessionBootstrapRequestSchema>;

export const UpdateProfileRequestSchema = z
  .object({
    displayName: z.string().trim().min(1).max(80).optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
    locale: z.string().trim().min(2).max(16).optional(),
    themePreference: ThemePreferenceSchema.optional(),
    onboardingCompleted: z.boolean().optional(),
    acceptAiConsent: z.boolean().optional(),
    notificationPreferences: NotificationPreferencesSchema.partial().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one profile field must be provided',
  });

export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequestSchema>;

export const AuthSessionResponseSchema = z.object({
  user: UserProfileSchema,
  isNewUser: z.boolean(),
});

export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;

export const RegisterRequestSchema = z.object({
  displayName: z.string().trim().min(2, 'Enter your name (at least 2 characters)').max(80),
  email: z.string().trim().email('Enter a valid email address'),
  password: PasswordSchema,
  timezone: z.string().trim().min(1).max(64).optional(),
  locale: z.string().trim().min(2).max(16).optional(),
});

export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const RequestRegistrationOtpSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter your full name (at least 2 characters)').max(80),
    email: z.string().trim().email('Enter a valid email address'),
    password: PasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm your password'),
    timezone: z.string().trim().min(1).max(64).optional(),
    locale: z.string().trim().min(2).max(16).optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type RequestRegistrationOtpRequest = z.infer<typeof RequestRegistrationOtpSchema>;

export const RequestRegistrationOtpResponseSchema = z.object({
  maskedEmail: z.string().min(1),
  expiresAt: z.string().datetime(),
  expiresInSeconds: z.number().int().positive(),
  cooldownSeconds: z.number().int().nonnegative(),
});

export type RequestRegistrationOtpResponse = z.infer<typeof RequestRegistrationOtpResponseSchema>;

export const ResendRegistrationOtpSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export type ResendRegistrationOtpRequest = z.infer<typeof ResendRegistrationOtpSchema>;

export const VerifyRegistrationOtpSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
});

export type VerifyRegistrationOtpRequest = z.infer<typeof VerifyRegistrationOtpSchema>;

export const VerifyRegistrationOtpResponseSchema = z.object({
  verificationToken: z.string().min(16),
  expiresAt: z.string().datetime(),
  maskedEmail: z.string().min(1),
});

export type VerifyRegistrationOtpResponse = z.infer<typeof VerifyRegistrationOtpResponseSchema>;

export const CompleteRegistrationSchema = z.object({
  verificationToken: z.string().trim().min(16, 'Invalid verification token'),
  password: z.string().optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  locale: z.string().trim().min(2).max(16).optional(),
});

export type CompleteRegistrationRequest = z.infer<typeof CompleteRegistrationSchema>;

export const LoginRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  timezone: z.string().trim().min(1).max(64).optional(),
  locale: z.string().trim().min(2).max(16).optional(),
});

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const ForgotPasswordRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;

export const LocalAuthResponseSchema = z.object({
  accessToken: z.string().min(1),
  customToken: z.string().min(1).optional(),
  user: UserProfileSchema,
  isNewUser: z.boolean(),
});

export type LocalAuthResponse = z.infer<typeof LocalAuthResponseSchema>;

