import { RADII, SPACING, TYPOGRAPHY } from '@momentum/shared';
import { ShieldCheck } from 'lucide-react-native';
import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from '../ui/Button';

interface AiConsentModalProps {
  visible: boolean;
  loading?: boolean;
  onAccept: () => void;
  onDecline: () => void;
}

export function AiConsentModal({
  visible,
  loading = false,
  onAccept,
  onDecline,
}: AiConsentModalProps) {
  const { theme } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDecline}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.colors.background,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={[styles.iconWrap, { backgroundColor: theme.colors.accentSurface }]}>
            <ShieldCheck size={24} color={theme.colors.accent} />
          </View>

          <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
            AI Extraction Consent
          </Text>

          <Text style={[styles.body, { color: theme.colors.textSecondary }]}>
            When you tap Extract, MOMENTUM sends the text, voice recording, image, or PDF you
            selected through our secure backend to <Text style={styles.bold}>Google Gemini</Text> to
            propose tasks, deadlines, and priorities.
          </Text>

          <Text style={[styles.body, { color: theme.colors.textSecondary }]}>
            Nothing is saved, scheduled, or shared automatically — you always review and confirm
            suggestions first.
          </Text>

          <View style={styles.actions}>
            <Button
              label="I Consent & Continue"
              onPress={onAccept}
              loading={loading}
            />
            <Button
              label="Not Now"
              variant="ghost"
              onPress={onDecline}
              disabled={loading}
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
    backgroundColor: 'rgba(20, 21, 19, 0.5)',
    justifyContent: 'center',
    padding: SPACING.md,
  },
  card: {
    borderRadius: RADII.cardLarge,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.lg,
  },
  body: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
  },
  bold: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
  },
  actions: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
});

