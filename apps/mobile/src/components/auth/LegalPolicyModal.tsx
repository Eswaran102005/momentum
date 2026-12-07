import { RADII, SPACING, TYPOGRAPHY } from '@momentum/shared';
import { ShieldCheck, X } from 'lucide-react-native';
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { PrimaryButton } from '../ui/PrimaryButton';

export type LegalDocumentType = 'terms' | 'privacy' | null;

interface LegalPolicyModalProps {
  document: LegalDocumentType;
  onClose: () => void;
}

export function LegalPolicyModal({ document, onClose }: LegalPolicyModalProps) {
  const { theme } = useTheme();
  if (!document) return null;

  const isTerms = document === 'terms';
  const title = isTerms ? 'Terms of Service' : 'Privacy Policy';

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <View style={[styles.iconPill, { backgroundColor: theme.colors.accentSurface }]}>
                <ShieldCheck size={18} color={theme.colors.accent} />
              </View>
              <Text style={[styles.title, { color: theme.colors.textPrimary }]}>{title}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <X size={20} color={theme.colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView style={styles.bodyScroll} showsVerticalScrollIndicator={false}>
            {isTerms ? (
              <View style={styles.sectionList}>
                <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
                  1. Account Responsibility
                </Text>
                <Text style={[styles.bodyText, { color: theme.colors.textSecondary }]}>
                  Your MOMENTUM account requires a verified email address and a strong password. You
                  are responsible for keeping your login credentials and verification codes private.
                </Text>

                <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
                  2. Confirmation-First AI Assistance
                </Text>
                <Text style={[styles.bodyText, { color: theme.colors.textSecondary }]}>
                  Smart Capture proposes tasks, deadlines, and summaries only when requested. Nothing
                  is added to your schedule or deleted without your review.
                </Text>

                <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
                  3. Acceptable Use
                </Text>
                <Text style={[styles.bodyText, { color: theme.colors.textSecondary }]}>
                  You agree not to abuse OTP verification endpoints, attempt automated scraping, or
                  upload illegal content.
                </Text>
              </View>
            ) : (
              <View style={styles.sectionList}>
                <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
                  1. Data We Collect
                </Text>
                <Text style={[styles.bodyText, { color: theme.colors.textSecondary }]}>
                  We collect your name, email address, timezone, tasks, and captures to operate
                  MOMENTUM. Passwords and OTP verification codes are strictly hashed and never stored
                  in plaintext.
                </Text>

                <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
                  2. Email Verification & Security
                </Text>
                <Text style={[styles.bodyText, { color: theme.colors.textSecondary }]}>
                  One-time verification codes expire after 5 minutes and are automatically deleted
                  after verification or expiry. Session tokens are kept in encrypted device storage.
                </Text>

                <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
                  3. Deletion & Control
                </Text>
                <Text style={[styles.bodyText, { color: theme.colors.textSecondary }]}>
                  You can delete your MOMENTUM account and all associated tasks and captures at any
                  time from Profile → Privacy & Data Control.
                </Text>
              </View>
            )}
          </ScrollView>

          <PrimaryButton label="Close" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 9, 13, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '80%',
    borderTopLeftRadius: RADII.cardLarge,
    borderTopRightRadius: RADII.cardLarge,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconPill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.lg,
  },
  bodyScroll: {
    maxHeight: 340,
  },
  sectionList: {
    gap: SPACING.sm,
    paddingBottom: SPACING.md,
  },
  sectionTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.heading,
    fontSize: TYPOGRAPHY.size.md,
    marginTop: SPACING.xs,
  },
  bodyText: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
  },
});

