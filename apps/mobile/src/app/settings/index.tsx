import { SPACING, TYPOGRAPHY } from '@momentum/shared';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { AppHeader } from '../../components/ui/AppHeader';
import { Card } from '../../components/ui/Card';
import { PrimaryButton } from '../../components/ui/PrimaryButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { TextField } from '../../components/ui/TextField';
import { apiClient } from '../../services/apiClient';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';

export default function AccountSettingsScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const userProfile = useAppStore((s) => s.userProfile);
  const setUserProfile = useAppStore((s) => s.setUserProfile);

  const [displayName, setDisplayName] = useState(userProfile?.displayName ?? '');
  const [timezone, setTimezone] = useState(userProfile?.timezone ?? 'UTC');
  const [locale, setLocale] = useState(userProfile?.locale ?? 'en');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleSave = async () => {
    if (displayName.trim().length < 2) {
      setMessage('Display name must be at least 2 characters.');
      return;
    }
    try {
      setSaving(true);
      setMessage(null);
      const res = await apiClient.updateProfile({
        displayName: displayName.trim(),
        timezone: timezone.trim() || 'UTC',
        locale: locale.trim() || 'en',
      });
      setUserProfile(res.user);
      router.back();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to save profile settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer>
      <AppHeader
        showBack
        eyebrow="Settings"
        title="Account & Preferences"
        subtitle="Manage your profile name, IANA timezone, and locale."
      />

      <Card style={styles.card}>
        <TextField
          label="Display name"
          value={displayName}
          onChangeText={setDisplayName}
        />
        <TextField
          label="Timezone (IANA)"
          value={timezone}
          onChangeText={setTimezone}
          placeholder="e.g., Asia/Kolkata, America/New_York"
        />
        <TextField
          label="Locale"
          value={locale}
          onChangeText={setLocale}
          placeholder="e.g., en-US"
        />
        {message ? (
          <Text style={[styles.errorText, { color: theme.colors.danger }]}>{message}</Text>
        ) : null}
      </Card>

      <PrimaryButton
        label="Save Preferences"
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
  errorText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
  },
});

