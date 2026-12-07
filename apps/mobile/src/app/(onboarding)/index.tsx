import { MOTION, RADII, SPACING, TYPOGRAPHY } from '@momentum/shared';
import { useRouter } from 'expo-router';
import { ArrowRight, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';

const SLIDES = [
  {
    title: 'Capture anything effortlessly',
    subtitle:
      'Drop tasks, voice memos, notes, receipts, or PDFs the moment they cross your mind.',
    icon: Sparkles,
  },
  {
    title: 'Review before anything acts',
    subtitle:
      'MOMENTUM proposes structured deadlines and priorities — nothing is saved or scheduled without your confirmation.',
    icon: ShieldCheck,
  },
  {
    title: 'Your Life, Under Control',
    subtitle:
      'A calm daily focus board designed around clarity, offline reliability, and respect for your attention.',
    icon: CheckCircle2,
  },
] as const;

export default function OnboardingScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const setHasCompletedIntro = useAppStore((s) => s.setHasCompletedIntro);
  const [step, setStep] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;

  const current = SLIDES[step] ?? SLIDES[0];
  const Icon = current.icon;

  const transitionTo = (nextStep: number) => {
    Animated.sequence([
      Animated.timing(fade, { toValue: 0.2, duration: MOTION.fast / 2, useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: MOTION.normal, useNativeDriver: true }),
    ]).start();
    setStep(nextStep);
  };

  const completeIntro = () => {
    setHasCompletedIntro(true);
    router.replace('/(auth)/sign-in');
  };

  const handleNext = () => {
    if (step < SLIDES.length - 1) {
      transitionTo(step + 1);
    } else {
      completeIntro();
    }
  };

  return (
    <ScreenContainer scrollable={false}>
      <View style={styles.topBar}>
        <Text style={[styles.wordmark, { color: theme.colors.accent }]}>MOMENTUM</Text>
        <Pressable onPress={completeIntro} hitSlop={8}>
          <Text style={[styles.skip, { color: theme.colors.textMuted }]}>Skip</Text>
        </Pressable>
      </View>

      <Animated.View style={[styles.heroArea, { opacity: fade }]}>
        <Card style={styles.iconCard}>
          <View style={[styles.iconCircle, { backgroundColor: theme.colors.accentSurface }]}>
            <Icon size={32} color={theme.colors.accent} />
          </View>
          <Text style={[styles.title, { color: theme.colors.textPrimary }]}>{current.title}</Text>
          <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
            {current.subtitle}
          </Text>
        </Card>
      </Animated.View>

      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((slide, index) => {
            const active = index === step;
            return (
              <View
                key={slide.title}
                style={[
                  styles.dot,
                  {
                    width: active ? 24 : 8,
                    backgroundColor: active ? theme.colors.accent : theme.colors.border,
                  },
                ]}
              />
            );
          })}
        </View>

        <Button
          label={step === SLIDES.length - 1 ? 'Get Started' : 'Continue'}
          onPress={handleNext}
          icon={<ArrowRight size={18} color={theme.colors.accentContrast} />}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
  },
  wordmark: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.md,
    letterSpacing: 1.5,
  },
  skip: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
  },
  heroArea: {
    flex: 1,
    justifyContent: 'center',
  },
  iconCard: {
    padding: SPACING.xl,
    borderRadius: RADII.cardLarge,
    gap: SPACING.md,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  title: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.xl,
    lineHeight: TYPOGRAPHY.lineHeight.xl,
  },
  subtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.md,
    lineHeight: TYPOGRAPHY.lineHeight.md,
  },
  footer: {
    gap: SPACING.lg,
    paddingBottom: SPACING.md,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  dot: {
    height: 8,
    borderRadius: RADII.pill,
  },
});

