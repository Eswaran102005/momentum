import { RADII, SPACING, TYPOGRAPHY, type ThemePreference } from '@momentum/shared';
import { useRouter } from 'expo-router';
import { deleteUser } from 'firebase/auth';
import {
  Bell,
  ChevronRight,
  CreditCard,
  ShieldCheck,
  Sliders,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '../../components/ui/AppHeader';
import { Card } from '../../components/ui/Card';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { AnimatedEntrance } from '../../components/ui/MotionPrimitives';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SecondaryButton } from '../../components/ui/SecondaryButton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { apiClient } from '../../services/apiClient';
import { useAuth } from '../../services/AuthProvider';
import { getFirebaseAuth } from '../../services/firebase';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';

const THEME_OPTIONS: { label: string; value: ThemePreference }[] = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
];

export default function ProfileScreen() {
  const router = useRouter();
  const { theme, preference, setPreference } = useTheme();
  const { authMode, signOut, firebaseUser } = useAuth();
  const userProfile = useAppStore((s) => s.userProfile);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const displayName = userProfile?.displayName ?? firebaseUser?.displayName ?? 'MOMENTUM Member';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const handleThemeSelect = async (next: ThemePreference) => {
    setPreference(next);
    try {
      await apiClient.updateProfile({ themePreference: next });
    } catch {
      // Local theme persists immediately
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
      setDeleteConfirmOpen(false);
      await signOut();
    } catch (err) {
      setDeleteConfirmOpen(false);
      Alert.alert(
        'Deletion Failed',
        err instanceof Error ? err.message : 'Unable to delete account right now.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const menuItems = [
    {
      title: 'Account & Preferences',
      subtitle: 'Display name, timezone, locale',
      icon: Sliders,
      route: '/settings' as const,
      toneColor: theme.colors.accent,
    },
    {
      title: 'Notifications & Quiet Hours',
      subtitle: 'Reminders, daily digest, quiet hours',
      icon: Bell,
      route: '/settings/notifications' as const,
      toneColor: theme.colors.info,
    },
    {
      title: 'Privacy, AI Consent & Security',
      subtitle: 'AI data controls and export policy',
      icon: ShieldCheck,
      route: '/settings/privacy' as const,
      toneColor: theme.colors.secondaryAccent,
    },
    {
      title: 'Subscription & Plan',
      subtitle: `Current plan: ${userProfile?.subscriptionTier ?? 'free'}`,
      icon: CreditCard,
      route: '/settings/subscription' as const,
      toneColor: theme.colors.highlight,
    },
  ];

  return (
    <ScreenContainer>
      <AnimatedEntrance delay={0}>
        <AppHeader eyebrow="Your Space" title="Profile" />
      </AnimatedEntrance>

      <AnimatedEntrance delay={55}>
        <Card style={styles.profileCard}>
          <View style={styles.profileRow}>
            <View style={[styles.avatar, { backgroundColor: theme.colors.surfaceCream }]}>
              <Text style={[styles.avatarText, { color: theme.colors.accent }]}>
                {initials || 'M'}
              </Text>
            </View>
            <View style={styles.profileMeta}>
              <Text style={[styles.name, { color: theme.colors.textPrimary }]}>{displayName}</Text>
              <Text style={[styles.email, { color: theme.colors.textSecondary }]}>
                {userProfile?.email ?? firebaseUser?.email ?? 'Signed in'}
              </Text>
              <View style={styles.badges}>
                <StatusBadge
                  label={`${userProfile?.subscriptionTier ?? 'free'} plan`}
                  tone="burgundy"
                />
                {userProfile?.emailVerified ? (
                  <StatusBadge label="Email verified" tone="success" dot />
                ) : null}
                <StatusBadge label={userProfile?.timezone ?? 'UTC'} tone="navy" />
              </View>
            </View>
          </View>
        </Card>
      </AnimatedEntrance>

      <AnimatedEntrance delay={110}>
        <Card style={styles.card}>
        <Text style={[styles.sectionLabel, { color: theme.colors.textMuted }]}>Appearance</Text>
        <View style={styles.themeRow}>
          {THEME_OPTIONS.map((option) => {
            const active = preference === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => void handleThemeSelect(option.value)}
                style={[
                  styles.themeChip,
                  {
                    backgroundColor: active ? theme.colors.accent : theme.colors.surfaceSubtle,
                    borderColor: active ? theme.colors.accent : theme.colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.themeChipText,
                    { color: active ? theme.colors.accentContrast : theme.colors.textSecondary },
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        </Card>
      </AnimatedEntrance>

      <AnimatedEntrance delay={165}>
        <Card padded={false} style={styles.menuCard}>
        {menuItems.map((item, idx) => {
          const Icon = item.icon;
          return (
            <Pressable
              key={item.title}
              onPress={() => router.push(item.route)}
              style={[
                styles.menuRow,
                idx < menuItems.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: theme.colors.border,
                },
              ]}
            >
              <View style={[styles.menuIconBox, { backgroundColor: theme.colors.surfaceSubtle }]}>
                <Icon size={18} color={item.toneColor} />
              </View>
              <View style={styles.menuCopy}>
                <Text style={[styles.menuTitle, { color: theme.colors.textPrimary }]}>
                  {item.title}
                </Text>
                <Text style={[styles.menuSubtitle, { color: theme.colors.textMuted }]}>
                  {item.subtitle}
                </Text>
              </View>
              <ChevronRight size={18} color={theme.colors.textMuted} />
            </Pressable>
          );
        })}
        </Card>
      </AnimatedEntrance>

      <AnimatedEntrance delay={210}>
        <View style={styles.actions}>
        <SecondaryButton label="Sign Out" tone="neutral" onPress={() => void signOut()} />
          <SecondaryButton
            label="Delete Account"
            tone="danger"
            onPress={() => setDeleteConfirmOpen(true)}
          />
        </View>
      </AnimatedEntrance>

      <ConfirmationDialog
        visible={deleteConfirmOpen}
        title="Delete Account Permanently?"
        message="This deletes your MOMENTUM profile, captures, and personal tasks. This action cannot be undone."
        confirmLabel="Delete Permanently"
        destructive
        loading={deleting}
        onConfirm={() => void executeDeleteAccount()}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  profileCard: {
    borderRadius: RADII.cardLarge,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.lg,
  },
  profileMeta: {
    flex: 1,
    gap: 4,
  },
  name: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.lg,
  },
  email: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.sm,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    marginTop: 4,
  },
  card: {
    gap: SPACING.sm,
  },
  sectionLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  themeRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  themeChip: {
    flex: 1,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  themeChipText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.sm,
  },
  menuCard: {
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
  },
  menuIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuCopy: {
    flex: 1,
    gap: 2,
  },
  menuTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.md,
  },
  menuSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
  },
  actions: {
    gap: SPACING.sm,
  },
});

