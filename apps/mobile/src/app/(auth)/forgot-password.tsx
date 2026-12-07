import { SPACING, TYPOGRAPHY } from '@momentum/shared';
import { Link } from 'expo-router';
import { sendPasswordResetEmail } from 'firebase/auth';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { TextField } from '../../components/ui/TextField';
import { apiClient } from '../../services/apiClient';
import { useAuth } from '../../services/AuthProvider';
import { getFirebaseAuth } from '../../services/firebase';
import { useTheme } from '../../theme/ThemeProvider';
import { ForgotPasswordSchema, mapFirebaseAuthError } from '../../utils/authValidation';

export default function ForgotPasswordScreen() {
  const { theme } = useTheme();
  const { authMode } = useAuth();

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleReset = async () => {
    const parsed = ForgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setEmailError(parsed.error.flatten().fieldErrors.email?.[0]);
      return;
    }

    try {
      setEmailError(undefined);
      setSubmitError(null);
      setLoading(true);

      if (authMode === 'firebase') {
        const auth = getFirebaseAuth();
        if (!auth) {
          throw new Error('Firebase authentication is unavailable.');
        }
        await sendPasswordResetEmail(auth, parsed.data.email);
      } else {
        await apiClient.forgotPassword({ email: parsed.data.email });
      }
      setSent(true);
    } catch (err) {
      setSubmitError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={[styles.brand, { color: theme.colors.accent }]}>ACCOUNT RECOVERY</Text>
          <Text style={[styles.title, { color: theme.colors.textPrimary }]}>Reset password</Text>
          <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
            Enter your registered email address to request account recovery.
          </Text>
        </View>

        <Card style={styles.formCard}>
          <TextField
            label="Email"
            placeholder="you@domain.com"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
            error={emailError}
          />

          {submitError ? (
            <Text style={[styles.message, { color: theme.colors.danger }]}>{submitError}</Text>
          ) : null}

          {sent ? (
            <Text style={[styles.message, { color: theme.colors.success }]}>
              If an account exists for {email.trim()}, recovery instructions have been recorded.
            </Text>
          ) : null}

          <Button label="Send Reset Link" onPress={handleReset} loading={loading} />

          <Link href="/(auth)/sign-in" asChild>
            <Pressable style={styles.backLink}>
              <Text style={[styles.linkText, { color: theme.colors.accent }]}>Back to Sign In</Text>
            </Pressable>
          </Link>
        </Card>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: SPACING.lg,
    paddingTop: SPACING.lg,
  },
  header: {
    gap: SPACING.xs,
  },
  brand: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.xs,
    letterSpacing: 1.6,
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
  message: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
  },
  backLink: {
    alignSelf: 'center',
    paddingVertical: SPACING.xs,
  },
  linkText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.sm,
  },
});
