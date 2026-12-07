import { describe, expect, it } from 'vitest';
import {
  evaluatePasswordStrength,
  ForgotPasswordSchema,
  mapFirebaseAuthError,
  maskEmailAddress,
  RegisterFormSchema,
  SignInSchema,
  SignUpSchema,
  VerifyRegistrationOtpSchema,
} from '../src/utils/authValidation';

describe('Mobile auth validation, strength & OTP schemas', () => {
  it('validates sign-in credentials', () => {
    expect(SignInSchema.safeParse({ email: 'alex@example.com', password: 'Password1' }).success).toBe(
      true
    );
    expect(SignInSchema.safeParse({ email: 'bad-email', password: '123' }).success).toBe(false);
  });

  it('enforces strong password rules and matching confirmation on registration', () => {
    expect(
      RegisterFormSchema.safeParse({
        fullName: 'Alex Rivera',
        email: 'alex@example.com',
        password: 'Password1',
        confirmPassword: 'Password1',
      }).success
    ).toBe(true);

    expect(
      RegisterFormSchema.safeParse({
        fullName: 'Alex Rivera',
        email: 'alex@example.com',
        password: 'Password1',
        confirmPassword: 'Password2',
      }).success
    ).toBe(false);

    expect(
      RegisterFormSchema.safeParse({
        fullName: '',
        email: 'invalid-email',
        password: 'weak',
        confirmPassword: 'weak',
      }).success
    ).toBe(false);

    expect(
      SignUpSchema.safeParse({
        displayName: 'Alex Rivera',
        email: 'alex@example.com',
        password: 'Password1',
      }).success
    ).toBe(true);
  });

  it('evaluates password strength levels accurately', () => {
    expect(evaluatePasswordStrength('').meetsPolicy).toBe(false);
    expect(evaluatePasswordStrength('short').meetsPolicy).toBe(false);
    expect(evaluatePasswordStrength('lowercase1').meetsPolicy).toBe(false);
    expect(evaluatePasswordStrength('Password1').meetsPolicy).toBe(true);
    expect(evaluatePasswordStrength('StrongPass!2026').label).toBe('Strong');
  });

  it('validates 6-digit OTP and masks email addresses cleanly', () => {
    expect(
      VerifyRegistrationOtpSchema.safeParse({ email: 'alex@example.com', otp: '123456' }).success
    ).toBe(true);
    expect(
      VerifyRegistrationOtpSchema.safeParse({ email: 'alex@example.com', otp: '12ab56' }).success
    ).toBe(false);
    expect(maskEmailAddress('Alex.Rivera@domain.com')).toBe('al***@domain.com');
  });

  it('validates forgot-password email', () => {
    expect(ForgotPasswordSchema.safeParse({ email: 'alex@example.com' }).success).toBe(true);
    expect(ForgotPasswordSchema.safeParse({ email: '' }).success).toBe(false);
  });

  it('maps Firebase error codes to user-friendly messages', () => {
    expect(mapFirebaseAuthError({ code: 'auth/invalid-credential' })).toContain(
      'Incorrect email or password'
    );
    expect(mapFirebaseAuthError({ code: 'auth/email-already-in-use' })).toContain(
      'already exists'
    );
  });
});
