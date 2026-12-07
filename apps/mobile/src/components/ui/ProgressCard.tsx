import { PALETTE, RADII, SPACING, TYPOGRAPHY } from '@momentum/shared';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../../theme/ThemeProvider';
import { Card } from './Card';
import { useReduceMotion } from './MotionPrimitives';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const RING_SIZE = 56;
const RING_STROKE = 5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface ProgressCardProps {
  todayCount: number;
  upcomingCount: number;
  inboxCount: number;
  completedCount: number;
}

export function ProgressCard({
  todayCount,
  upcomingCount,
  inboxCount,
  completedCount,
}: ProgressCardProps) {
  const { theme } = useTheme();
  const reduceMotion = useReduceMotion();
  const totalToday = todayCount + completedCount;
  const pct = totalToday > 0 ? Math.round((completedCount / totalToday) * 100) : 0;

  const progress = useSharedValue(pct / 100);

  useEffect(() => {
    const target = pct / 100;
    progress.value = reduceMotion
      ? target
      : withTiming(target, {
          duration: 520,
          easing: Easing.out(Easing.cubic),
        });
  }, [pct, progress, reduceMotion]);

  const animatedBarStyle = useAnimatedStyle(() => ({
    width: `${Math.round(progress.value * 100)}%`,
  }));

  const ringProps = useAnimatedProps(() => ({
    strokeDashoffset: RING_CIRCUMFERENCE * (1 - progress.value),
  }));

  return (
    <Card style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.progressHeader}>
          <Text style={[styles.eyebrow, { color: theme.colors.highlight }]}>TODAY&apos;S MOMENTUM</Text>
          <Text style={[styles.title, { color: theme.colors.textPrimary }]}>Daily Progress</Text>
          <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
            {completedCount} of {totalToday} focus tasks completed
          </Text>
        </View>

        <View style={styles.ringWrap}>
          <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={theme.colors.surfaceCream}
              strokeWidth={RING_STROKE}
              fill="none"
            />
            <AnimatedCircle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={theme.colors.accent}
              strokeWidth={RING_STROKE}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={RING_CIRCUMFERENCE}
              animatedProps={ringProps}
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
            />
          </Svg>
          <View style={styles.ringCenter}>
            <Text style={[styles.pctText, { color: theme.colors.accent }]}>{pct}%</Text>
          </View>
        </View>
      </View>

      <View style={[styles.track, { backgroundColor: theme.colors.surfaceCream }]}>
        <Animated.View
          style={[
            styles.fill,
            { backgroundColor: PALETTE.roseCrimson },
            animatedBarStyle,
          ]}
        />
      </View>

      <View style={[styles.metricsRow, { backgroundColor: theme.colors.surfaceSubtle }]}>
        <View style={styles.metricCell}>
          <Text style={[styles.metricValue, { color: theme.colors.accent }]}>{todayCount}</Text>
          <Text style={[styles.metricLabel, { color: theme.colors.textMuted }]}>Focus</Text>
        </View>
        <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
        <View style={styles.metricCell}>
          <Text style={[styles.metricValue, { color: theme.colors.info }]}>{upcomingCount}</Text>
          <Text style={[styles.metricLabel, { color: theme.colors.textMuted }]}>Upcoming</Text>
        </View>
        <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
        <View style={styles.metricCell}>
          <Text style={[styles.metricValue, { color: theme.colors.secondaryAccent }]}>
            {inboxCount}
          </Text>
          <Text style={[styles.metricLabel, { color: theme.colors.textMuted }]}>Inbox</Text>
        </View>
        <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
        <View style={styles.metricCell}>
          <Text style={[styles.metricValue, { color: theme.colors.highlight }]}>
            {completedCount}
          </Text>
          <Text style={[styles.metricLabel, { color: theme.colors.textMuted }]}>Done</Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.cardLarge,
    gap: SPACING.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  progressHeader: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: 10,
    letterSpacing: 1.2,
  },
  title: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.lg,
  },
  subtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
  },
  ringWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pctText: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: 13,
  },
  track: {
    height: 7,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: RADII.pill,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: SPACING.xs,
    borderRadius: RADII.md,
  },
  metricCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  metricValue: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.lg,
  },
  metricLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: 11,
  },
  divider: {
    width: 1,
    height: 26,
  },
});
