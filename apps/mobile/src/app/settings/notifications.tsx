import { SPACING, TYPOGRAPHY } from '@momentum/shared';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { AppHeader } from '../../components/ui/AppHeader';
import { Card } from '../../components/ui/Card';
import { PrimaryButton } from '../../components/ui/PrimaryButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { apiClient } from '../../services/apiClient';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';

export default function NotificationSettingsScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const userProfile = useAppStore((s) => s.userProfile);
  const setUserProfile = useAppStore((s) => s.setUserProfile);

  const prefs = userProfile?.notificationPreferences;
  const [pushEnabled, setPushEnabled] = useState(prefs?.pushEnabled ?? true);
  const [dailyDigestEnabled, setDailyDigestEnabled] = useState(prefs?.dailyDigestEnabled ?? true);
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(prefs?.quietHoursEnabled ?? true);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    try {
      setSaving(true);
      const res = await apiClient.updateProfile({
        notificationPreferences: {
          pushEnabled,
          dailyDigestEnabled,
          quietHoursEnabled,
        },
      });
      setUserProfile(res.user);
      router.back();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer>
      <AppHeader
        showBack
        eyebrow="Settings"
        title="Notifications"
        subtitle="Control reminders, morning digest, and quiet hours."
      />

      <Card style={styles.card}>
        <View style={styles.row}>
          <View style={styles.copy}>
            <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
              Push Reminders
            </Text>
            <Text style={[styles.desc, { color: theme.colors.textMuted }]}>
              Receive timely alerts for scheduled reminders
            </Text>
          </View>
          <Switch
            value={pushEnabled}
            onValueChange={setPushEnabled}
            trackColor={{ true: theme.colors.accent, false: theme.colors.border }}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

        <View style={styles.row}>
          <View style={styles.copy}>
            <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
              Daily Morning Digest
            </Text>
            <Text style={[styles.desc, { color: theme.colors.textMuted }]}>
              Summary of focus tasks at {prefs?.dailyDigestHour ?? 8}:00 AM
            </Text>
          </View>
          <Switch
            value={dailyDigestEnabled}
            onValueChange={setDailyDigestEnabled}
            trackColor={{ true: theme.colors.accent, false: theme.colors.border }}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

        <View style={styles.row}>
          <View style={styles.copy}>
            <Text style={[styles.title, { color: theme.colors.textPrimary }]}>Quiet Hours</Text>
            <Text style={[styles.desc, { color: theme.colors.textMuted }]}>
              Pause non-urgent alerts from {prefs?.quietHoursStartHour ?? 22}:00 to{' '}
              {prefs?.quietHoursEndHour ?? 7}:00
            </Text>
          </View>
          <Switch
            value={quietHoursEnabled}
            onValueChange={setQuietHoursEnabled}
            trackColor={{ true: theme.colors.accent, false: theme.colors.border }}
          />
        </View>
      </Card>

      <PrimaryButton
        label="Save Notification Settings"
        onPress={() => void handleSave()}
        loading={saving}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.md,
  },
  desc: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
  },
  divider: {
    height: 1,
  },
});

