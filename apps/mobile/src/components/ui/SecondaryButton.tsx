import { RADII, SPACING, TYPOGRAPHY } from '@momentum/shared';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useTheme } from '../../theme/ThemeProvider';
import { useReduceMotion } from './MotionPrimitives';
import type { ButtonProps } from './PrimaryButton';

export interface SecondaryButtonProps extends ButtonProps {
  tone?: 'wine' | 'neutral' | 'danger';
}

export function SecondaryButton({
  label,
  onPress,
  tone = 'wine',
  loading = false,
  disabled = false,
  icon,
  style,
  accessibilityLabel,
}: SecondaryButtonProps) {
  const { theme } = useTheme();
  const reduceMotion = useReduceMotion();
  const scale = useSharedValue(1);
  const isDisabled = disabled || loading;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const bgColor =
    tone === 'danger'
      ? theme.colors.dangerSurface
      : tone === 'wine'
        ? theme.colors.surfaceCream
        : theme.colors.surface;

  const borderColor =
    tone === 'danger'
      ? theme.colors.danger
      : tone === 'wine'
        ? theme.colors.secondaryAccent
        : theme.colors.border;

  const textColor =
    tone === 'danger'
      ? theme.colors.danger
      : tone === 'wine'
        ? theme.colors.secondaryAccent
        : theme.colors.textPrimary;

  return (
    <Animated.View style={[animatedStyle, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        disabled={isDisabled}
        onPress={onPress}
        onPressIn={() => {
          if (!reduceMotion && !isDisabled) {
            scale.value = withSpring(0.97, { damping: 18, stiffness: 320 });
          }
        }}
        onPressOut={() => {
          if (!reduceMotion) {
            scale.value = withSpring(1, { damping: 16, stiffness: 280 });
          }
        }}
        style={[
          styles.button,
          {
            backgroundColor: bgColor,
            borderColor,
            opacity: isDisabled ? 0.55 : 1,
          },
        ]}
      >
        {loading ? (
          <ActivityIndicator size="small" color={textColor} />
        ) : (
          <>
            {icon}
            <Text style={[styles.label, { color: textColor }]}>{label}</Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  label: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.md,
    lineHeight: TYPOGRAPHY.lineHeight.md,
  },
});
