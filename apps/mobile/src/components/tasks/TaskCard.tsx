import { RADII, SPACING, TYPOGRAPHY, type Task } from '@momentum/shared';
import { Check, ChevronRight, Trash2 } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ReanimatedSwipeable, {
  SwipeDirection,
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../../theme/ThemeProvider';
import { useReduceMotion } from '../ui/MotionPrimitives';
import { StatusBadge } from '../ui/StatusBadge';

export interface TaskCardProps {
  task: Task;
  onToggle: (task: Task) => void;
  onDelete?: (task: Task) => void;
  onPress?: (task: Task) => void;
  disabled?: boolean;
}

const ACTION_WIDTH = 112;

export function TaskCard({
  task,
  onToggle,
  onDelete,
  onPress,
  disabled = false,
}: TaskCardProps) {
  const { theme } = useTheme();
  const reduceMotion = useReduceMotion();
  const isCompleted = task.status === 'completed';
  const rowOpacity = useSharedValue(isCompleted ? 0.78 : 1);
  const checkScale = useSharedValue(1);
  const swipeableRef = useRef<SwipeableMethods>(null);
  const triggeringRef = useRef(false);

  useEffect(() => {
    rowOpacity.value = withTiming(isCompleted ? 0.78 : 1, { duration: reduceMotion ? 0 : 180 });
  }, [isCompleted, reduceMotion, rowOpacity]);

  const handleTogglePress = () => {
    if (!reduceMotion) {
      checkScale.value = withSequence(
        withTiming(0.84, { duration: 70 }),
        withSpring(1.12, { damping: 14, stiffness: 320 }),
        withSpring(1, { damping: 16, stiffness: 260 })
      );
    }
    onToggle(task);
  };

  const rowAnimatedStyle = useAnimatedStyle(() => ({
    opacity: rowOpacity.value,
  }));

  const checkAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkScale.value }],
  }));

  const priorityAccentColor =
    task.priority === 'urgent'
      ? theme.colors.danger
      : task.priority === 'high'
        ? theme.colors.highlight
        : task.priority === 'medium'
          ? theme.colors.info
          : theme.colors.border;

  const priorityTone =
    task.priority === 'urgent'
      ? 'danger'
      : task.priority === 'high'
        ? 'crimson'
        : task.priority === 'medium'
          ? 'navy'
          : 'neutral';

  const renderLeftActions = () => (
    <View style={[styles.leftAction, { backgroundColor: theme.colors.accent }]}>
      <Check size={18} color={theme.colors.accentContrast} strokeWidth={2.5} />
      <Text style={[styles.actionText, { color: theme.colors.accentContrast }]}>
        {isCompleted ? 'Reopen' : 'Complete'}
      </Text>
    </View>
  );

  const renderRightActions = () => (
    <View style={[styles.rightAction, { backgroundColor: theme.colors.danger }]}>
      <Text style={[styles.actionText, { color: theme.colors.accentContrast }]}>Delete</Text>
      <Trash2 size={18} color={theme.colors.accentContrast} />
    </View>
  );

  const handleSwipeWillOpen = (direction: SwipeDirection.LEFT | SwipeDirection.RIGHT) => {
    if (disabled || triggeringRef.current) return;
    triggeringRef.current = true;

    setTimeout(() => {
      swipeableRef.current?.close();
    }, 120);

    setTimeout(() => {
      triggeringRef.current = false;
    }, 450);

    if (direction === SwipeDirection.RIGHT) {
      onToggle(task);
    } else if (direction === SwipeDirection.LEFT && onDelete) {
      onDelete(task);
    }
  };

  return (
    <ReanimatedSwipeable
      ref={swipeableRef}
      friction={1.5}
      dragOffsetFromLeft={10}
      dragOffsetFromRight={-10}
      leftThreshold={48}
      rightThreshold={48}
      overshootLeft={false}
      overshootRight={false}
      renderLeftActions={renderLeftActions}
      renderRightActions={onDelete ? renderRightActions : undefined}
      onSwipeableWillOpen={handleSwipeWillOpen}
      containerStyle={styles.swipeContainer}
    >
      <Animated.View style={rowAnimatedStyle}>
        <View
          style={[
            styles.row,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View
            style={[
              styles.priorityStrip,
              { backgroundColor: isCompleted ? theme.colors.border : priorityAccentColor },
            ]}
          />
          <Animated.View style={checkAnimatedStyle}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isCompleted, disabled }}
              accessibilityLabel={`Toggle ${task.title}`}
              disabled={disabled}
              onPress={handleTogglePress}
              hitSlop={8}
              style={[
                styles.checkbox,
                {
                  borderColor: isCompleted ? theme.colors.accent : theme.colors.border,
                  backgroundColor: isCompleted ? theme.colors.accent : 'transparent',
                },
              ]}
            >
              {isCompleted ? (
                <Check size={14} color={theme.colors.accentContrast} strokeWidth={2.5} />
              ) : null}
            </Pressable>
          </Animated.View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open details for ${task.title}`}
            onPress={() => (onPress ? onPress(task) : handleTogglePress())}
            style={styles.contentPressable}
          >
            <View style={styles.content}>
              <Text
                numberOfLines={2}
                style={[
                  styles.title,
                  {
                    color: isCompleted ? theme.colors.textMuted : theme.colors.textPrimary,
                    textDecorationLine: isCompleted ? 'line-through' : 'none',
                  },
                ]}
              >
                {task.title}
              </Text>

              <View style={styles.metaRow}>
                <StatusBadge label={task.priority} tone={priorityTone} dot />
                {task.category ? (
                  <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>
                    {task.category}
                  </Text>
                ) : null}
                {task.status === 'inbox' ? (
                  <StatusBadge label="Inbox" tone="wine" />
                ) : null}
                {task.id.startsWith('offline:') ? (
                  <StatusBadge label="Pending sync" tone="warning" />
                ) : null}
              </View>
            </View>
            {onPress ? <ChevronRight size={16} color={theme.colors.textMuted} /> : null}
          </Pressable>
        </View>
      </Animated.View>
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  swipeContainer: {
    borderRadius: RADII.card,
    overflow: 'hidden',
  },
  leftAction: {
    width: ACTION_WIDTH,
    height: '100%',
    borderRadius: RADII.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  rightAction: {
    width: ACTION_WIDTH,
    height: '100%',
    borderRadius: RADII.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  actionText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADII.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  priorityStrip: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 3.5,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentPressable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  content: {
    flex: 1,
    gap: SPACING.xs,
  },
  title: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.md,
    lineHeight: TYPOGRAPHY.lineHeight.md,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  metaText: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
  },
});

