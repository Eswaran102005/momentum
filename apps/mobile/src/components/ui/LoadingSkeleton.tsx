import { RADII, SPACING } from '@momentum/shared';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../../theme/ThemeProvider';
import { Card } from './Card';
import { useReduceMotion } from './MotionPrimitives';

interface LoadingSkeletonProps {
  rows?: number;
}

function SkeletonRow({ index, reduceMotion }: { index: number; reduceMotion: boolean }) {
  const { theme } = useTheme();
  const opacity = useSharedValue(reduceMotion ? 0.65 : 0.45);

  useEffect(() => {
    if (reduceMotion) {
      opacity.value = 0.65;
      return;
    }
    opacity.value = withDelay(
      index * 120,
      withRepeat(
        withSequence(
          withTiming(0.92, { duration: 680, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.42, { duration: 680, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      )
    );
  }, [index, opacity, reduceMotion]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Card style={styles.card}>
      <Animated.View
        style={[
          styles.lineWide,
          { backgroundColor: theme.colors.surfaceSubtle },
          pulseStyle,
        ]}
      />
      <Animated.View
        style={[
          styles.lineShort,
          { backgroundColor: theme.colors.surfaceSubtle },
          pulseStyle,
        ]}
      />
    </Card>
  );
}

export function LoadingSkeleton({ rows = 3 }: LoadingSkeletonProps) {
  const reduceMotion = useReduceMotion();
  return (
    <View style={styles.stack}>
      {Array.from({ length: rows }).map((_, idx) => (
        <SkeletonRow key={idx} index={idx} reduceMotion={reduceMotion} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: SPACING.sm,
  },
  card: {
    gap: SPACING.sm,
  },
  lineWide: {
    height: 16,
    width: '72%',
    borderRadius: RADII.sm,
  },
  lineShort: {
    height: 12,
    width: '40%',
    borderRadius: RADII.sm,
  },
});
