import { SPACING, TYPOGRAPHY } from '@momentum/shared';
import { AlertCircle, WifiOff } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { LoadingSkeleton } from './LoadingSkeleton';
import { SecondaryButton } from './SecondaryButton';

interface StateViewProps {
  kind: 'loading' | 'empty' | 'error' | 'offline';
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function StateView({
  kind,
  title,
  description,
  actionLabel,
  onAction,
}: StateViewProps) {
  const { theme } = useTheme();

  if (kind === 'loading') {
    return <LoadingSkeleton rows={3} />;
  }

  if (kind === 'empty') {
    return (
      <EmptyState
        title={title}
        description={description}
        actionLabel={actionLabel}
        onAction={onAction}
      />
    );
  }

  const Icon = kind === 'error' ? AlertCircle : WifiOff;
  const iconColor = kind === 'error' ? theme.colors.danger : theme.colors.warning;

  return (
    <Card style={styles.container}>
      <View
        style={[
          styles.iconBadge,
          {
            backgroundColor:
              kind === 'error' ? theme.colors.dangerSurface : theme.colors.warningSurface,
          },
        ]}
      >
        <Icon size={20} color={iconColor} />
      </View>
      <Text style={[styles.title, { color: theme.colors.textPrimary }]}>{title}</Text>
      {description ? (
        <Text style={[styles.description, { color: theme.colors.textMuted }]}>{description}</Text>
      ) : null}
      {actionLabel && onAction ? (
        <SecondaryButton label={actionLabel} onPress={onAction} style={styles.cta} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xl,
    paddingHorizontal: SPACING.lg,
    gap: SPACING.sm,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  title: {
    fontFamily: TYPOGRAPHY.fontFamily.heading,
    fontSize: TYPOGRAPHY.size.md,
    lineHeight: TYPOGRAPHY.lineHeight.md,
    textAlign: 'center',
  },
  description: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
    textAlign: 'center',
  },
  cta: {
    marginTop: SPACING.sm,
    minWidth: 140,
  },
});
