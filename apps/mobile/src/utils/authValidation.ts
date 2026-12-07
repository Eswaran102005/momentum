import {
  evaluatePasswordStrength,
  maskEmailAddress,
  PASSWORD_POLICY,
  PasswordSchema,
  RequestRegistrationOtpSchema,
  VerifyRegistrationOtpSchema,
} from '@momentum/shared';
import { z } from 'zod';

export {
  evaluatePasswordStrength,
  maskEmailAddress,
  PASSWORD_POLICY,
  PasswordSchema,
  RequestRegistrationOtpSchema,
  VerifyRegistrationOtpSchema,
};

export const SignInSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const SignUpSchema = z.object({
  displayName: z.string().trim().min(2, 'Enter your name (at least 2 characters)').max(80),
  email: z.string().trim().email('Enter a valid email address'),
  password: PasswordSchema,
});

export const RegisterFormSchema = RequestRegistrationOtpSchema;

export const ForgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your credentials.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return 'Network error while reaching Firebase Authentication.';
    default:
      return error instanceof Error ? error.message : 'Authentication failed. Please try again.';
  }
}
