import { SPACING, TYPOGRAPHY } from '@momentum/shared';
import * as WebBrowser from 'expo-web-browser';
import { deleteUser } from 'firebase/auth';
import { ExternalLink, ShieldCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { LegalPolicyModal, type LegalDocumentType } from '../../components/auth/LegalPolicyModal';
import { AppHeader } from '../../components/ui/AppHeader';
import { Card } from '../../components/ui/Card';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { AnimatedEntrance } from '../../components/ui/MotionPrimitives';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SecondaryButton } from '../../components/ui/SecondaryButton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { apiClient, getApiBaseUrl } from '../../services/apiClient';
import { useAuth } from '../../services/AuthProvider';
import { getFirebaseAuth } from '../../services/firebase';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';

export default function PrivacySettingsScreen() {
  const { theme } = useTheme();
  const { authMode, signOut } = useAuth();
  const userProfile = useAppStore((s) => s.userProfile);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocumentType>(null);

  const webRoot = getApiBaseUrl().replace(/\/api\/v1\/?$/, '');

  const openLegalDocument = async (path: '/privacy' | '/terms' | '/delete-account', fallback?: LegalDocumentType) => {
    const url = `${webRoot}${path}`;
    try {
      if (url.startsWith('https://') || url.startsWith('http://')) {
        await WebBrowser.openBrowserAsync(url);
        return;
      }
    } catch {
      // Fallback to built-in modal if browser cannot open URL offline
    }
    if (fallback) {
      setLegalDoc(fallback);
    }
  };

  const executeDeleteAccount = async () => {
    try {
      setDeleting(true);
      await apiClient.deleteAccount();
      if (authMode === 'firebase') {
        const auth = getFirebaseAuth();
        if (auth?.currentUser) {
          await deleteUser(auth.currentUser);
        }
      }
      setConfirmOpen(false);
      await signOut();
    } catch (err) {
      setConfirmOpen(false);
      Alert.alert(
        'Deletion Failed',
        err instanceof Error ? err.message : 'Unable to delete account right now.'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ScreenContainer>
      <AnimatedEntrance delay={0}>
        <AppHeader
          showBack
          eyebrow="Security & Privacy"
          title="Privacy & Data Control"
          subtitle="MOMENTUM never acts, messages, or purchases without your confirmation."
        />
      </AnimatedEntrance>

      <AnimatedEntrance delay={50}>
        <Card style={styles.card}>
          <View style={styles.row}>
            <ShieldCheck size={20} color={theme.colors.accent} />
            <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
              AI Processing Consent
            </Text>
          </View>
          <StatusBadge
            label={userProfile?.aiConsentAcceptedAt ? 'Consent granted' : 'Not yet accepted'}
            tone={userProfile?.aiConsentAcceptedAt ? 'success' : 'warning'}
          />
          <Text style={[styles.body, { color: theme.colors.textSecondary }]}>
            Captured items are processed via Google Gemini solely when you submit a Smart Capture
            for extraction. Suggestions always wait for your approval before saving.
          </Text>
        </Card>
      </AnimatedEntrance>

      <AnimatedEntrance delay={100}>
        <Card style={styles.card}>
          <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
            Data Minimization & Storage
          </Text>
          <Text style={[styles.body, { color: theme.colors.textSecondary }]}>
            Authentication tokens are stored securely on-device via Android Keystore /
            expo-secure-store. Deleting your account permanently removes your profile, tasks, and
            capture records.
          </Text>
        </Card>
      </AnimatedEntrance>

      <AnimatedEntrance delay={150}>
        <Card style={styles.card}>
          <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
            Legal & Compliance Links
          </Text>
          <Pressable
            onPress={() => void openLegalDocument('/privacy', 'privacy')}
            style={[styles.linkRow, { borderColor: theme.colors.border }]}
          >
            <Text style={[styles.linkText, { color: theme.colors.accent }]}>Privacy Policy</Text>
            <ExternalLink size={16} color={theme.colors.textMuted} />
          </Pressable>
          <Pressable
            onPress={() => void openLegalDocument('/terms', 'terms')}
            style={[styles.linkRow, { borderColor: theme.colors.border }]}
          >
            <Text style={[styles.linkText, { color: theme.colors.accent }]}>Terms of Service</Text>
            <ExternalLink size={16} color={theme.colors.textMuted} />
          </Pressable>
          <Pressable
            onPress={() => void openLegalDocument('/delete-account')}
            style={[styles.linkRow, { borderColor: theme.colors.border }]}
          >
            <Text style={[styles.linkText, { color: theme.colors.accent }]}>
              Web Account Deletion Portal
            </Text>
            <ExternalLink size={16} color={theme.colors.textMuted} />
          </Pressable>
        </Card>
      </AnimatedEntrance>

      <AnimatedEntrance delay={200}>
        <SecondaryButton
          label="Delete Account & Data"
          tone="danger"
          onPress={() => setConfirmOpen(true)}
        />
      </AnimatedEntrance>

      <ConfirmationDialog
        visible={confirmOpen}
        title="Delete Account Permanently?"
        message="This removes your profile, tasks, and captures permanently. This cannot be undone."
        confirmLabel="Delete Permanently"
        destructive
        loading={deleting}
        onConfirm={() => void executeDeleteAccount()}
        onCancel={() => setConfirmOpen(false)}
      />

      <LegalPolicyModal document={legalDoc} onClose={() => setLegalDoc(null)} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  title: {
    fontFamily: TYPOGRAPHY.fontFamily.heading,
    fontSize: TYPOGRAPHY.size.md,
  },
  body: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
    borderTopWidth: 1,
  },
  linkText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.sm,
  },
});
