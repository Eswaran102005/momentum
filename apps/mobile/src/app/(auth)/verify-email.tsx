import {
  OTP_RESEND_COOLDOWN_SECONDS,
  PALETTE,
  RADII,
  SPACING,
  TYPOGRAPHY,
} from '@momentum/shared';
import { getCalendars, getLocales } from 'expo-localization';
import { useRouter } from 'expo-router';
import { AlertCircle, ArrowLeft, Clock, MailCheck, RefreshCw, ShieldAlert } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { AnimatedOtpSuccess } from '../../components/auth/AnimatedOtpSuccess';
import { Card } from '../../components/ui/Card';
import { PrimaryButton } from '../../components/ui/PrimaryButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SecondaryButton } from '../../components/ui/SecondaryButton';
import { apiClient, ApiClientError } from '../../services/apiClient';
import { useAuth } from '../../services/AuthProvider';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';
import { ephemeralRegistration } from '../../utils/ephemeralRegistration';

type VerificationPhase =
  | 'entry'
  | 'verifying'
  | 'invalid'
  | 'expired'
  | 'resending'
  | 'networkError'
  | 'deliveryError'
  | 'accountCreationFailed'
  | 'verified';

const OTP_LENGTH = 6;
const EMPTY_DIGITS = ['', '', '', '', '', ''];

interface OtpDigitCellProps {
  index: number;
  digit: string;
  focused: boolean;
  hasError: boolean;
  disabled: boolean;
  reduceMotion: boolean;
  inputRef: (node: React.ComponentRef<typeof TextInput> | null) => void;
  onFocusIndex: (index: number) => void;
  onChangeDigit: (index: number, value: string) => void;
  onBackspace: (index: number) => void;
}

function OtpDigitCell({
  index,
  digit,
  focused,
  hasError,
  disabled,
  reduceMotion,
  inputRef,
  onFocusIndex,
  onChangeDigit,
  onBackspace,
}: OtpDigitCellProps) {
  const { theme } = useTheme();
  const isFilled = digit.length > 0;

  const enterOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const enterTranslate = useSharedValue(reduceMotion ? 0 : 12);
  const popScale = useSharedValue(1);
  const activeProgress = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      enterOpacity.value = 1;
      enterTranslate.value = 0;
      return;
    }
    const staggerDelay = index * 45;
    enterOpacity.value = withDelay(staggerDelay, withTiming(1, { duration: 220 }));
    enterTranslate.value = withDelay(
      staggerDelay,
      withSpring(0, { damping: 18, stiffness: 210 })
    );
  }, [enterOpacity, enterTranslate, index, reduceMotion]);

  useEffect(() => {
    activeProgress.value = withTiming(focused ? 1 : 0, { duration: reduceMotion ? 0 : 180 });
  }, [activeProgress, focused, reduceMotion]);

  useEffect(() => {
    if (!isFilled || reduceMotion) {
      popScale.value = 1;
      return;
    }
    popScale.value = withSequence(
      withTiming(0.94, { duration: 55 }),
      withSpring(1, { damping: 16, stiffness: 260 })
    );
  }, [digit, isFilled, popScale, reduceMotion]);

  const defaultBorder = hasError ? theme.colors.danger : theme.colors.border;
  const focusedBorder = hasError ? theme.colors.danger : PALETTE.deepBurgundy;
  const filledBg = theme.mode === 'dark' ? PALETTE.darkCreamTint : PALETTE.warmCream;

  const animatedCellStyle = useAnimatedStyle(() => ({
    opacity: enterOpacity.value,
    borderColor: interpolateColor(activeProgress.value, [0, 1], [defaultBorder, focusedBorder]),
    transform: [
      { translateY: enterTranslate.value },
      { scale: popScale.value },
    ],
  }));

  return (
    <Animated.View
      style={[
        styles.otpCell,
        {
          backgroundColor: isFilled ? filledBg : theme.colors.surface,
        },
        animatedCellStyle,
      ]}
    >
      <TextInput
        ref={inputRef}
        value={digit}
        editable={!disabled}
        keyboardType="number-pad"
        returnKeyType={index === OTP_LENGTH - 1 ? 'done' : 'next'}
        textContentType="oneTimeCode"
        autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
        maxLength={OTP_LENGTH}
        selectTextOnFocus
        accessibilityLabel={`Verification digit ${index + 1}`}
        onFocus={() => onFocusIndex(index)}
        onChangeText={(text) => onChangeDigit(index, text)}
        onKeyPress={(e) => {
          if (e.nativeEvent.key === 'Backspace') {
            onBackspace(index);
          }
        }}
        style={[
          styles.otpInput,
          {
            color: theme.colors.textPrimary,
          },
        ]}
      />
    </Animated.View>
  );
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function VerifyEmailScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { establishSessionFromAuthResult } = useAuth();

  const pendingRegistration = useAppStore((s) => s.pendingRegistration);
  const setPendingRegistration = useAppStore((s) => s.setPendingRegistration);
  const clearPendingRegistration = useAppStore((s) => s.clearPendingRegistration);

  const [digits, setDigits] = useState<string[]>(EMPTY_DIGITS);
  const [focusedIndex, setFocusedIndex] = useState<number>(0);
  const [phase, setPhase] = useState<VerificationPhase>('entry');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const inputRefs = useRef<(React.ComponentRef<typeof TextInput> | null)[]>([]);
  const submittingRef = useRef(false);
  const autoSubmittedCodeRef = useRef<string | null>(null);
  const navigationTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const screenOpacity = useSharedValue(0);
  const screenTranslate = useSharedValue(16);
  const rowShake = useSharedValue(0);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      setReduceMotion(enabled);
      if (enabled) {
        screenOpacity.value = 1;
        screenTranslate.value = 0;
      } else {
        screenOpacity.value = withTiming(1, { duration: 240 });
        screenTranslate.value = withSpring(0, { damping: 18, stiffness: 180 });
      }
    });
  }, [screenOpacity, screenTranslate]);

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    return () => {
      if (navigationTimeoutRef.current) {
        clearTimeout(navigationTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!pendingRegistration && phase !== 'verified') {
      router.replace('/register');
    }
  }, [pendingRegistration, phase, router]);

  const expirySecondsRemaining = useMemo(() => {
    if (!pendingRegistration?.expiresAt) return 0;
    return Math.max(0, Math.ceil((new Date(pendingRegistration.expiresAt).getTime() - nowMs) / 1000));
  }, [nowMs, pendingRegistration?.expiresAt]);

  const resendCooldownRemaining = useMemo(() => {
    if (!pendingRegistration?.resendAvailableAt) return 0;
    return Math.max(
      0,
      Math.ceil((new Date(pendingRegistration.resendAvailableAt).getTime() - nowMs) / 1000)
    );
  }, [nowMs, pendingRegistration?.resendAvailableAt]);

  const isExpired = Boolean(
    pendingRegistration &&
      !pendingRegistration.verificationToken &&
      expirySecondsRemaining <= 0
  );

  useEffect(() => {
    if (isExpired && phase !== 'resending' && phase !== 'verified' && phase !== 'accountCreationFailed') {
      setPhase('expired');
      setStatusMessage('Your verification code has expired');
    }
  }, [isExpired, phase]);

  const triggerShake = useCallback(() => {
    if (reduceMotion) return;
    rowShake.value = withSequence(
      withTiming(-10, { duration: 45 }),
      withTiming(10, { duration: 45 }),
      withTiming(-7, { duration: 45 }),
      withTiming(7, { duration: 45 }),
      withTiming(0, { duration: 45 })
    );
  }, [reduceMotion, rowShake]);

  const completeVerifiedAccount = useCallback(
    async (verificationToken: string) => {
      try {
        const calendar = getCalendars()[0];
        const locale = getLocales()[0];
        const completed = await apiClient.completeRegistration({
          verificationToken,
          password: ephemeralRegistration.getPassword(),
          timezone: calendar?.timeZone ?? 'UTC',
          locale: locale?.languageTag ?? 'en',
        });

        ephemeralRegistration.clear();
        setPhase('verified');
        setStatusMessage(null);

        navigationTimeoutRef.current = setTimeout(
          () => {
            void establishSessionFromAuthResult(completed);
          },
          reduceMotion ? 350 : 1400
        );
      } catch (err) {
        if (err instanceof ApiClientError && err.code === 'NETWORK_ERROR') {
          setPhase('networkError');
          setStatusMessage('Network interrupted while finishing your account setup. Tap below to retry.');
          return;
        }
        setPhase('accountCreationFailed');
        setStatusMessage(
          err instanceof Error
            ? err.message
            : 'Unable to finish creating your account. Please retry.'
        );
      }
    },
    [establishSessionFromAuthResult, reduceMotion]
  );

  const submitOtp = useCallback(
    async (codeOverride?: string) => {
      if (!pendingRegistration || submittingRef.current) return;
      if (phase === 'verified' || phase === 'verifying') return;

      const code = (codeOverride ?? digits.join('')).replace(/\D/g, '');
      if (code.length !== OTP_LENGTH) {
        setPhase('invalid');
        setStatusMessage('Enter all 6 digits from your email.');
        triggerShake();
        return;
      }

      if (isExpired) {
        setPhase('expired');
        setStatusMessage('Your verification code has expired');
        return;
      }

      submittingRef.current = true;
      setPhase('verifying');
      setStatusMessage(null);

      try {
        const verified = await apiClient.verifyRegistrationOtp({
          email: pendingRegistration.email,
          otp: code,
        });

        setPendingRegistration({
          ...pendingRegistration,
          verificationToken: verified.verificationToken,
          verificationTokenExpiresAt: verified.expiresAt,
        });

        await completeVerifiedAccount(verified.verificationToken);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Verification failed. Please try again.';
        if (err instanceof ApiClientError && err.code === 'NETWORK_ERROR') {
          setPhase('networkError');
          setStatusMessage('Network connection interrupted. Please check your internet and retry.');
        } else if (msg.toLowerCase().includes('expired')) {
          setPhase('expired');
          setStatusMessage('Your verification code has expired');
        } else {
          setPhase('invalid');
          setStatusMessage(msg);
          triggerShake();
        }
      } finally {
        submittingRef.current = false;
      }
    },
    [
      completeVerifiedAccount,
      digits,
      isExpired,
      pendingRegistration,
      phase,
      setPendingRegistration,
      triggerShake,
    ]
  );

  const currentCode = digits.join('');

  useEffect(() => {
    if (
      currentCode.length === OTP_LENGTH &&
      autoSubmittedCodeRef.current !== currentCode &&
      phase !== 'verifying' &&
      phase !== 'verified' &&
      phase !== 'resending' &&
      !isExpired
    ) {
      autoSubmittedCodeRef.current = currentCode;
      void submitOtp(currentCode);
    }
  }, [currentCode, isExpired, phase, submitOtp]);

  const handleBackNavigation = useCallback(() => {
    if (phase === 'verifying' || phase === 'verified') {
      return true;
    }
    ephemeralRegistration.clear();
    clearPendingRegistration();
    router.replace('/register');
    return true;
  }, [clearPendingRegistration, phase, router]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', handleBackNavigation);
    return () => subscription.remove();
  }, [handleBackNavigation]);

  const handleDigitChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.replace(/\D/g, '');
    autoSubmittedCodeRef.current = null;
    if (phase === 'invalid' || phase === 'networkError' || phase === 'deliveryError') {
      setPhase('entry');
      setStatusMessage(null);
    }

    if (cleaned.length > 1) {
      const next = [...digits];
      const startIndex = cleaned.length >= OTP_LENGTH ? 0 : index;
      for (let i = 0; i < OTP_LENGTH - startIndex && i < cleaned.length; i += 1) {
        next[startIndex + i] = cleaned[i] ?? '';
      }
      setDigits(next);
      const nextFocus = Math.min(OTP_LENGTH - 1, startIndex + cleaned.length);
      inputRefs.current[nextFocus]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    setDigits(next);

    if (cleaned && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleBackspace = (index: number) => {
    autoSubmittedCodeRef.current = null;
    if (digits[index]) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }
    if (index > 0) {
      const next = [...digits];
      next[index - 1] = '';
      setDigits(next);
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleResend = async () => {
    if (!pendingRegistration || resendCooldownRemaining > 0 || submittingRef.current) {
      return;
    }

    submittingRef.current = true;
    setPhase('resending');
    setStatusMessage(null);

    try {
      const res = await apiClient.resendRegistrationOtp({
        email: pendingRegistration.email,
      });

      autoSubmittedCodeRef.current = null;
      setDigits(EMPTY_DIGITS);
      setPendingRegistration({
        ...pendingRegistration,
        maskedEmail: res.maskedEmail,
        expiresAt: res.expiresAt,
        resendAvailableAt: new Date(
          Date.now() + (res.cooldownSeconds || OTP_RESEND_COOLDOWN_SECONDS) * 1000
        ).toISOString(),
        verificationToken: null,
        verificationTokenExpiresAt: null,
      });
      setPhase('entry');
      setStatusMessage('A fresh 6-digit verification code has been sent to your email.');
      inputRefs.current[0]?.focus();
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NETWORK_ERROR') {
        setPhase('networkError');
        setStatusMessage('Network error while resending code. Please try again.');
      } else {
        setPhase('deliveryError');
        setStatusMessage(
          err instanceof Error
            ? err.message
            : 'Unable to deliver verification email right now.'
        );
      }
    } finally {
      submittingRef.current = false;
    }
  };

  const handleRetryAccountCreation = async () => {
    if (!pendingRegistration?.verificationToken || submittingRef.current) return;
    submittingRef.current = true;
    setPhase('verifying');
    setStatusMessage(null);
    await completeVerifiedAccount(pendingRegistration.verificationToken);
    submittingRef.current = false;
  };

  const entranceStyle = useAnimatedStyle(() => ({
    opacity: screenOpacity.value,
    transform: [{ translateY: screenTranslate.value }],
  }));

  const rowShakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: rowShake.value }],
  }));

  if (!pendingRegistration) {
    return null;
  }

  const inputsDisabled = phase === 'verifying' || phase === 'verified' || phase === 'resending';
  const showErrorBorder = phase === 'invalid' || phase === 'expired';

  return (
    <ScreenContainer>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View style={[styles.container, entranceStyle]}>
          {phase !== 'verified' ? (
            <Pressable
              onPress={handleBackNavigation}
              hitSlop={10}
              style={styles.backRow}
              disabled={phase === 'verifying'}
            >
              <ArrowLeft size={18} color={theme.colors.textSecondary} />
              <Text style={[styles.backText, { color: theme.colors.textSecondary }]}>
                Edit email address
              </Text>
            </Pressable>
          ) : null}

          {phase === 'verified' ? (
            <Card style={styles.card}>
              <AnimatedOtpSuccess reduceMotion={reduceMotion} />
            </Card>
          ) : (
            <>
              <View style={styles.header}>
                <View style={[styles.mailIconWrap, { backgroundColor: theme.colors.accentSurface }]}>
                  <MailCheck size={24} color={PALETTE.deepBurgundy} />
                </View>
                <Text style={[styles.brand, { color: theme.colors.accent }]}>MOMENTUM</Text>
                <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
                  Verify your email
                </Text>
                <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
                  Enter the 6-digit verification code sent to{' '}
                  <Text style={[styles.maskedEmail, { color: theme.colors.textPrimary }]}>
                    {pendingRegistration.maskedEmail}
                  </Text>
                </Text>
              </View>

              <Card style={styles.card}>
                <View style={styles.timerRow}>
                  <View style={styles.timerBadge}>
                    <Clock
                      size={14}
                      color={isExpired ? theme.colors.danger : PALETTE.midnightNavy}
                    />
                    <Text
                      style={[
                        styles.timerText,
                        { color: isExpired ? theme.colors.danger : theme.colors.info },
                      ]}
                    >
                      {isExpired
                        ? 'Code expired'
                        : `Expires in ${formatCountdown(expirySecondsRemaining)}`}
                    </Text>
                  </View>
                  <Text style={[styles.attemptHint, { color: theme.colors.textMuted }]}>
                    6-digit OTP
                  </Text>
                </View>

                <Animated.View style={[styles.otpRow, rowShakeStyle]}>
                  {digits.map((digit, index) => (
                    <OtpDigitCell
                      key={index}
                      index={index}
                      digit={digit}
                      focused={focusedIndex === index}
                      hasError={showErrorBorder}
                      disabled={inputsDisabled}
                      reduceMotion={reduceMotion}
                      inputRef={(node) => {
                        inputRefs.current[index] = node;
                      }}
                      onFocusIndex={setFocusedIndex}
                      onChangeDigit={handleDigitChange}
                      onBackspace={handleBackspace}
                    />
                  ))}
                </Animated.View>

                {phase === 'verifying' ? (
                  <View style={styles.loadingState} accessibilityLiveRegion="polite">
                    <ActivityIndicator size="small" color={PALETTE.deepBurgundy} />
                    <Text style={[styles.loadingText, { color: theme.colors.textPrimary }]}>
                      Verifying your email...
                    </Text>
                  </View>
                ) : null}

                {statusMessage ? (
                  <View
                    style={[
                      styles.banner,
                      {
                        backgroundColor:
                          phase === 'entry'
                            ? theme.colors.successSurface
                            : theme.colors.dangerSurface,
                        borderColor:
                          phase === 'entry' ? theme.colors.success : theme.colors.danger,
                      },
                    ]}
                    accessibilityLiveRegion="polite"
                  >
                    {phase === 'entry' ? (
                      <MailCheck size={16} color={theme.colors.success} />
                    ) : phase === 'expired' ? (
                      <ShieldAlert size={16} color={theme.colors.danger} />
                    ) : (
                      <AlertCircle size={16} color={theme.colors.danger} />
                    )}
                    <Text
                      style={[
                        styles.bannerText,
                        {
                          color: phase === 'entry' ? theme.colors.success : theme.colors.danger,
                        },
                      ]}
                    >
                      {statusMessage}
                    </Text>
                  </View>
                ) : null}

                {phase === 'accountCreationFailed' && pendingRegistration.verificationToken ? (
                  <PrimaryButton
                    label="Retry Account Setup"
                    onPress={() => void handleRetryAccountCreation()}
                  />
                ) : (
                  <PrimaryButton
                    label={phase === 'verifying' ? 'Verifying your email...' : 'Verify Email'}
                    onPress={() => void submitOtp()}
                    loading={phase === 'verifying'}
                    disabled={
                      currentCode.length !== OTP_LENGTH ||
                      inputsDisabled ||
                      isExpired
                    }
                  />
                )}

                <View style={styles.resendWrap}>
                  <SecondaryButton
                    label={
                      phase === 'resending'
                        ? 'Sending new code...'
                        : resendCooldownRemaining > 0
                          ? `Resend OTP in ${resendCooldownRemaining}s`
                          : 'Resend OTP'
                    }
                    onPress={() => void handleResend()}
                    disabled={resendCooldownRemaining > 0 || inputsDisabled}
                    loading={phase === 'resending'}
                    icon={
                      <RefreshCw
                        size={16}
                        color={
                          resendCooldownRemaining > 0 || inputsDisabled
                            ? theme.colors.textMuted
                            : theme.colors.accent
                        }
                      />
                    }
                  />
                </View>
              </Card>
            </>
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xl,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    alignSelf: 'flex-start',
    paddingVertical: SPACING.xs,
  },
  backText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
  },
  header: {
    gap: SPACING.xs,
  },
  mailIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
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
  maskedEmail: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
  },
  card: {
    gap: SPACING.md,
    padding: SPACING.lg,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timerText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.xs,
  },
  attemptHint: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
  },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  otpCell: {
    flex: 1,
    height: 56,
    maxWidth: 52,
    borderWidth: 1.75,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpInput: {
    width: '100%',
    height: '100%',
    textAlign: 'center',
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: 22,
  },
  loadingState: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  loadingText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
  },
  bannerText: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
  },
  resendWrap: {
    marginTop: 2,
  },
});
