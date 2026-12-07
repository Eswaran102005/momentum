import { RADII, SPACING, TYPOGRAPHY } from '@momentum/shared';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

export type StatusTone =
  | 'burgundy'
  | 'wine'
  | 'navy'
  | 'crimson'
  | 'pink'
  | 'cream'
  | 'success'
  | 'warning'
  | 'danger'
  | 'neutral';

interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
  dot?: boolean;
}

export function StatusBadge({ label, tone = 'neutral', dot = false }: StatusBadgeProps) {
  const { theme } = useTheme();

  const palette = (() => {
    switch (tone) {
      case 'burgundy':
        return { bg: theme.colors.accentSurface, fg: theme.colors.accent };
      case 'wine':
        return { bg: theme.colors.surfaceCream, fg: theme.colors.secondaryAccent };
      case 'navy':
        return { bg: theme.colors.infoSurface, fg: theme.colors.info };
      case 'crimson':
        return { bg: theme.colors.accentSurface, fg: theme.colors.highlight };
      case 'pink':
        return { bg: theme.colors.accentSurface, fg: theme.colors.decorativeDot };
      case 'cream':
        return { bg: theme.colors.surfaceCream, fg: theme.colors.textPrimary };
      case 'success':
        return { bg: theme.colors.successSurface, fg: theme.colors.success };
      case 'warning':
        return { bg: theme.colors.warningSurface, fg: theme.colors.warning };
      case 'danger':
        return { bg: theme.colors.dangerSurface, fg: theme.colors.danger };
      default:
        return { bg: theme.colors.surfaceSubtle, fg: theme.colors.textSecondary };
    }
  })();

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      {dot ? <View style={[styles.dot, { backgroundColor: palette.fg }]} /> : null}
      <Text style={[styles.label, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: 11,
    textTransform: 'capitalize',
  },
});

