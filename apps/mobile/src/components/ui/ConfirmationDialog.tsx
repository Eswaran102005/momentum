import { RADII, SPACING, TYPOGRAPHY } from '@momentum/shared';
import { AlertTriangle } from 'lucide-react-native';
import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { PrimaryButton } from './PrimaryButton';
import { SecondaryButton } from './SecondaryButton';

interface ConfirmationDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmationDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmationDialogProps) {
  const { theme } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.dialog,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View
            style={[
              styles.iconWrap,
              {
                backgroundColor: destructive
                  ? theme.colors.dangerSurface
                  : theme.colors.surfaceCream,
              },
            ]}
          >
            <AlertTriangle
              size={22}
              color={destructive ? theme.colors.danger : theme.colors.accent}
            />
          </View>

          <Text style={[styles.title, { color: theme.colors.textPrimary }]}>{title}</Text>
          <Text style={[styles.message, { color: theme.colors.textSecondary }]}>{message}</Text>

          <View style={styles.actions}>
            {destructive ? (
              <SecondaryButton
                label={confirmLabel}
                tone="danger"
                loading={loading}
                onPress={onConfirm}
              />
            ) : (
              <PrimaryButton label={confirmLabel} loading={loading} onPress={onConfirm} />
            )}
            <SecondaryButton
              label={cancelLabel}
              tone="neutral"
              disabled={loading}
              onPress={onCancel}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 9, 13, 0.55)',
    justifyContent: 'center',
    padding: SPACING.md,
  },
  dialog: {
    borderRadius: RADII.cardLarge,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  title: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.lg,
  },
  message: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
  },
  actions: {
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
});

