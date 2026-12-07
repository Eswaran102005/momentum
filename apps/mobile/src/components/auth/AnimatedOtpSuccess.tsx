import { PALETTE, SPACING, TYPOGRAPHY } from '@momentum/shared';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../../theme/ThemeProvider';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

const SIZE = 96;
const STROKE_WIDTH = 4.5;
const RADIUS = (SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const CHECK_PATH_LENGTH = 56;

interface AnimatedOtpSuccessProps {
  reduceMotion: boolean;
}

export function AnimatedOtpSuccess({ reduceMotion }: AnimatedOtpSuccessProps) {
  const { theme } = useTheme();
  const circleOffset = useSharedValue(reduceMotion ? 0 : CIRCUMFERENCE);
  const checkOffset = useSharedValue(reduceMotion ? 0 : CHECK_PATH_LENGTH);
  const badgeScale = useSharedValue(reduceMotion ? 1 : 0.9);
  const textOpacity = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      circleOffset.value = 0;
      checkOffset.value = 0;
      badgeScale.value = 1;
      textOpacity.value = 1;
      return;
    }

    badgeScale.value = withSpring(1, { damping: 14, stiffness: 180 });
    circleOffset.value = withTiming(0, {
      duration: 420,
      easing: Easing.out(Easing.cubic),
    });
    checkOffset.value = withDelay(
      260,
      withTiming(0, {
        duration: 320,
        easing: Easing.out(Easing.cubic),
      })
    );
    textOpacity.value = withDelay(240, withTiming(1, { duration: 280 }));
  }, [badgeScale, checkOffset, circleOffset, reduceMotion, textOpacity]);

  const circleAnimatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circleOffset.value,
  }));

  const checkAnimatedProps = useAnimatedProps(() => ({
    strokeDashoffset: checkOffset.value,
  }));

  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: badgeScale.value }],
  }));

  const textStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
  }));

  return (
    <View style={styles.container} accessibilityLiveRegion="polite">
      <Animated.View
        style={[
          styles.circleWrap,
          { backgroundColor: theme.mode === 'dark' ? PALETTE.darkCreamTint : PALETTE.warmCream },
          scaleStyle,
        ]}
      >
        <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            stroke={theme.colors.border}
            strokeWidth={STROKE_WIDTH}
            fill="none"
          />
          <AnimatedCircle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            stroke={PALETTE.deepBurgundy}
            strokeWidth={STROKE_WIDTH}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={CIRCUMFERENCE}
            animatedProps={circleAnimatedProps}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
          <AnimatedPath
            d="M31 50 L43 62 L66 36"
            stroke={PALETTE.roseCrimson}
            strokeWidth={5}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            strokeDasharray={CHECK_PATH_LENGTH}
            animatedProps={checkAnimatedProps}
          />
        </Svg>
      </Animated.View>

      <Animated.View style={[styles.copyWrap, textStyle]}>
        <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
          Email Verified Successfully
        </Text>
        <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
          Your MOMENTUM account is ready
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.lg,
    paddingVertical: SPACING.lg,
  },
  circleWrap: {
    width: SIZE + 16,
    height: SIZE + 16,
    borderRadius: (SIZE + 16) / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyWrap: {
    alignItems: 'center',
    gap: SPACING.xs,
  },
  title: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.xl,
    lineHeight: TYPOGRAPHY.lineHeight.xl,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.md,
    lineHeight: TYPOGRAPHY.lineHeight.md,
    textAlign: 'center',
  },
});

