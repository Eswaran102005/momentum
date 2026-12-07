import { PALETTE, RADII, SPACING } from '@momentum/shared';
import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

interface CardProps extends ViewProps {
  children: React.ReactNode;
  padded?: boolean;
  elevated?: boolean;
  variant?: 'default' | 'cream' | 'navy';
}

export function Card({
  children,
  padded = true,
  elevated = true,
  variant = 'default',
  style,
  ...rest
}: CardProps) {
  const { theme } = useTheme();

  const backgroundColor =
    variant === 'cream'
      ? theme.colors.surfaceCream
      : variant === 'navy'
        ? theme.colors.infoSurface
        : elevated
          ? theme.colors.surface
          : theme.colors.surfaceSubtle;

  return (
    <View
      style={[
        styles.base,
        elevated && styles.shadow,
        {
          backgroundColor,
          borderColor: theme.colors.border,
          shadowColor: theme.mode === 'dark' ? '#000000' : PALETTE.deepBurgundy,
          padding: padded ? SPACING.md : 0,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: RADII.card,
    borderWidth: 1,
  },
  shadow: {
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.055,
    shadowRadius: 14,
    elevation: 2,
  },
});
