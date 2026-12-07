import { SPACING, TYPOGRAPHY } from '@momentum/shared';
import { Link } from 'expo-router';
import { signInWithEmailAndPassword } from 'firebase/auth';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { AnimatedEntrance } from '../../components/ui/MotionPrimitives';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { TextField } from '../../components/ui/TextField';
import { useAuth } from '../../services/AuthProvider';
import { getFirebaseAuth } from '../../services/firebase';
import { useTheme } from '../../theme/ThemeProvider';
import { mapFirebaseAuthError, SignInSchema } from '../../utils/authValidation';

export default function SignInScreen() {
  const { theme } = useTheme();
  const { authMode, signInLocal } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSignIn = async () => {
    const parsed = SignInSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flattened.email?.[0],
        password: flattened.password?.[0],
      });
      return;
    }

    try {
      setFieldErrors({});
      setSubmitError(null);
      setLoading(true);

      if (authMode === 'firebase') {
        const auth = getFirebaseAuth();
        if (!auth) {
          throw new Error('Firebase authentication is unavailable.');
        }
        await signInWithEmailAndPassword(auth, parsed.data.email, parsed.data.password);
      } else {
        await signInLocal(parsed.data.email, parsed.data.password);
      }
    } catch (err) {
      setSubmitError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.container}>
          <AnimatedEntrance delay={0}>
            <View style={styles.header}>
              <Text style={[styles.brand, { color: theme.colors.accent }]}>MOMENTUM</Text>
              <Text style={[styles.title, { color: theme.colors.textPrimary }]}>Welcome back</Text>
              <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
                Sign in to review your captures and today&apos;s focus.
              </Text>
            </View>
          </AnimatedEntrance>

          <AnimatedEntrance delay={70}>
            <Card style={styles.formCard}>
            <TextField
              label="Email"
              placeholder="you@domain.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              value={email}
              onChangeText={setEmail}
              error={fieldErrors.email}
            />

            <TextField
              label="Password"
              placeholder="Enter your password"
              isPassword
              autoCapitalize="none"
              value={password}
              onChangeText={setPassword}
              error={fieldErrors.password}
            />

            {submitError ? (
              <Text style={[styles.errorBanner, { color: theme.colors.danger }]}>
                {submitError}
              </Text>
            ) : null}

            <Button label="Sign In" onPress={handleSignIn} loading={loading} />

            <Link href="/(auth)/forgot-password" asChild>
              <Pressable style={styles.linkButton}>
                <Text style={[styles.linkText, { color: theme.colors.accent }]}>
                  Forgot password?
                </Text>
              </Pressable>
            </Link>
            </Card>
          </AnimatedEntrance>

          <AnimatedEntrance delay={130}>
            <View style={styles.footerRow}>
              <Text style={[styles.footerText, { color: theme.colors.textSecondary }]}>
                New to MOMENTUM?
              </Text>
              <Link href="/register" asChild>
                <Pressable>
                  <Text style={[styles.linkText, { color: theme.colors.accent }]}>
                    Create account
                  </Text>
                </Pressable>
              </Link>
            </View>
          </AnimatedEntrance>
        </View>
      </KeyboardAvoidingView>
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
  errorBanner: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
  },
  linkButton: {
    alignSelf: 'center',
    paddingVertical: SPACING.xs,
  },
  linkText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.sm,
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
});
