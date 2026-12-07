import { evaluatePasswordStrength, SPACING, TYPOGRAPHY } from '@momentum/shared';
import { getCalendars, getLocales } from 'expo-localization';
import { Link, useRouter } from 'expo-router';
import { ShieldCheck } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LegalPolicyModal, type LegalDocumentType } from '../../components/auth/LegalPolicyModal';
import { PasswordStrengthMeter } from '../../components/auth/PasswordStrengthMeter';
import { Card } from '../../components/ui/Card';
import { PrimaryButton } from '../../components/ui/PrimaryButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { TextField } from '../../components/ui/TextField';
import { apiClient, ApiClientError } from '../../services/apiClient';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';
import { mapFirebaseAuthError, RegisterFormSchema } from '../../utils/authValidation';
import { ephemeralRegistration } from '../../utils/ephemeralRegistration';

type RegisterField = 'fullName' | 'email' | 'password' | 'confirmPassword';

export default function RegisterScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const setPendingRegistration = useAppStore((s) => s.setPendingRegistration);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [touched, setTouched] = useState<Partial<Record<RegisterField, boolean>>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocumentType>(null);

  const submittingRef = useRef(false);

  const passwordStrength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const validation = useMemo(
    () =>
      RegisterFormSchema.safeParse({
        fullName,
        email,
        password,
        confirmPassword,
      }),
    [confirmPassword, email, fullName, password]
  );

  const fieldErrors = useMemo(() => {
    if (validation.success) {
      return {};
    }
    const flattened = validation.error.flatten().fieldErrors;
    return {
      fullName: flattened.fullName?.[0],
      email: flattened.email?.[0],
      password: flattened.password?.[0],
      confirmPassword: flattened.confirmPassword?.[0],
    };
  }, [validation]);

  const visibleError = (field: RegisterField): string | undefined => {
    if (!touched[field] && !submitAttempted) return undefined;
    return fieldErrors[field];
  };

  const handleBlur = (field: RegisterField) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const canSubmit = validation.success && !loading;

  const handleCreateAccount = async () => {
    setSubmitAttempted(true);
    if (!validation.success || submittingRef.current) {
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    setSubmitError(null);

    try {
      const calendar = getCalendars()[0];
      const locale = getLocales()[0];
      const normalizedEmail = validation.data.email.trim().toLowerCase();

      const res = await apiClient.requestRegistrationOtp({
        fullName: validation.data.fullName.trim(),
        email: normalizedEmail,
        password: validation.data.password,
        confirmPassword: validation.data.confirmPassword,
        timezone: calendar?.timeZone ?? 'UTC',
        locale: locale?.languageTag ?? 'en',
      });

      ephemeralRegistration.setPassword(validation.data.password);
      setPendingRegistration({
        email: normalizedEmail,
        maskedEmail: res.maskedEmail,
        fullName: validation.data.fullName.trim(),
        expiresAt: res.expiresAt,
        resendAvailableAt: new Date(Date.now() + res.cooldownSeconds * 1000).toISOString(),
        verificationToken: null,
        verificationTokenExpiresAt: null,
      });

      router.push('/verify-email');
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NETWORK_ERROR') {
        setSubmitError(
          'Unable to reach the MOMENTUM server. Check your connection and try again.'
        );
      } else {
        setSubmitError(mapFirebaseAuthError(err));
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <ScreenContainer>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.container}>
          <View style={styles.header}>
            <View style={styles.brandRow}>
              <Text style={[styles.brand, { color: theme.colors.accent }]}>MOMENTUM</Text>
              <View style={[styles.verifiedBadge, { backgroundColor: theme.colors.accentSurface }]}>
                <ShieldCheck size={13} color={theme.colors.accent} />
                <Text style={[styles.badgeText, { color: theme.colors.accent }]}>
                  Email Verified Security
                </Text>
              </View>
            </View>
            <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
              Create your account
            </Text>
            <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
              We&apos;ll send a 6-digit verification code to confirm your email before activating your
              workspace.
            </Text>
          </View>

          <Card style={styles.formCard}>
            <TextField
              label="Full Name"
              placeholder="Alex Rivera"
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              value={fullName}
              onChangeText={(text) => {
                setFullName(text);
                if (submitError) setSubmitError(null);
              }}
              onBlur={() => handleBlur('fullName')}
              error={visibleError('fullName')}
            />

            <TextField
              label="Email Address"
              placeholder="you@domain.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                if (submitError) setSubmitError(null);
              }}
              onBlur={() => handleBlur('email')}
              error={visibleError('email')}
            />

            <View style={styles.passwordSection}>
              <TextField
                label="Password"
                placeholder="At least 8 chars with A-Z, a-z, 0-9"
                isPassword
                autoCapitalize="none"
                textContentType="newPassword"
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  if (submitError) setSubmitError(null);
                }}
                onBlur={() => handleBlur('password')}
                error={visibleError('password')}
              />
              <PasswordStrengthMeter strength={passwordStrength} visible={password.length > 0} />
            </View>

            <TextField
              label="Confirm Password"
              placeholder="Re-enter your password"
              isPassword
              autoCapitalize="none"
              textContentType="newPassword"
              value={confirmPassword}
              onChangeText={(text) => {
                setConfirmPassword(text);
                if (submitError) setSubmitError(null);
              }}
              onBlur={() => handleBlur('confirmPassword')}
              error={visibleError('confirmPassword')}
            />

            {submitError ? (
              <View
                style={[
                  styles.errorBox,
                  {
                    backgroundColor: theme.colors.dangerSurface,
                    borderColor: theme.colors.danger,
                  },
                ]}
                accessibilityLiveRegion="polite"
              >
                <Text style={[styles.errorBanner, { color: theme.colors.danger }]}>
                  {submitError}
                </Text>
              </View>
            ) : null}

            <PrimaryButton
              label={loading ? 'Sending verification code...' : 'Create Account'}
              onPress={() => void handleCreateAccount()}
              loading={loading}
              disabled={!canSubmit}
            />

            <Text style={[styles.legalText, { color: theme.colors.textMuted }]}>
              By creating an account, you agree to our{' '}
              <Text
                style={[styles.legalLink, { color: theme.colors.accent }]}
                onPress={() => setLegalDoc('terms')}
              >
                Terms of Service
              </Text>{' '}
              and{' '}
              <Text
                style={[styles.legalLink, { color: theme.colors.accent }]}
                onPress={() => setLegalDoc('privacy')}
              >
                Privacy Policy
              </Text>
              .
            </Text>
          </Card>

          <View style={styles.footerRow}>
            <Text style={[styles.footerText, { color: theme.colors.textSecondary }]}>
              Already have an account?
            </Text>
            <Link href="/(auth)/sign-in" asChild>
              <Pressable hitSlop={8}>
                <Text style={[styles.linkText, { color: theme.colors.accent }]}>Sign in</Text>
              </Pressable>
            </Link>
          </View>
        </View>
      </KeyboardAvoidingView>

      <LegalPolicyModal document={legalDoc} onClose={() => setLegalDoc(null)} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  header: {
    gap: SPACING.xs,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  brand: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.xs,
    letterSpacing: 1.6,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: 11,
  },
  title: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.xxl,
    lineHeight: TYPOGRAPHY.lineHeight.xxl,
  },
  subtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.md,
    lineHeight: TYPOGRAPHY.lineHeight.md,
  },
  formCard: {
    gap: SPACING.md,
    padding: SPACING.lg,
  },
  passwordSection: {
    gap: SPACING.xs,
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: SPACING.sm,
  },
  errorBanner: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
  },
  legalText: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
    lineHeight: TYPOGRAPHY.lineHeight.xs,
    textAlign: 'center',
  },
  legalLink: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    textDecorationLine: 'underline',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  footerText: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.sm,
  },
  linkText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.sm,
  },
});

