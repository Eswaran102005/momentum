import { SPACING, TYPOGRAPHY } from '@momentum/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Bell, Clock } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '../../components/ui/AppHeader';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PrimaryButton } from '../../components/ui/PrimaryButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SecondaryButton } from '../../components/ui/SecondaryButton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useDashboard } from '../../hooks/useDashboard';
import { useTasks, useUpdateTask } from '../../hooks/useTasks';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';

export default function ReminderDetailScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const userProfile = useAppStore((s) => s.userProfile);
  const { data: tasksData } = useTasks();
  const { data: dashData } = useDashboard();
  const updateTask = useUpdateTask();

  const [feedback, setFeedback] = useState<string | null>(null);

  const task = useMemo(() => {
    const pool = [
      ...(tasksData?.tasks ?? []),
      ...(dashData?.focusTasks ?? []),
      ...(dashData?.upcomingTasks ?? []),
      ...(dashData?.inboxTasks ?? []),
    ];
    return pool.find((t) => t.id === id) ?? null;
  }, [dashData, id, tasksData?.tasks]);

  if (!task) {
    return (
      <ScreenContainer>
        <AppHeader showBack title="Reminder Details" />
        <EmptyState
          title="Reminder not found"
          description="Return to your dashboard or plan view."
          actionLabel="Go Back"
          onAction={() => router.back()}
        />
      </ScreenContainer>
    );
  }

  const reminderDate = task.reminderAt ?? task.dueAt;
  const formatted = reminderDate
    ? new Intl.DateTimeFormat(undefined, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(reminderDate))
    : 'No reminder time scheduled';

  const setReminderOffset = async (nextIso: string | null, label: string) => {
    try {
      await updateTask.mutateAsync({
        taskId: task.id,
        patch: {
          reminderAt: nextIso,
          baseSyncVersion: task.syncVersion,
          clientUpdatedAt: new Date().toISOString(),
        },
      });
      setFeedback(label);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update reminder.');
    }
  };

  const inOneHour = () => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    void setReminderOffset(d.toISOString(), 'Reminder set for 1 hour from now.');
  };

  const tomorrowMorning = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    void setReminderOffset(d.toISOString(), 'Reminder set for tomorrow at 9:00 AM.');
  };

  return (
    <ScreenContainer>
      <AppHeader showBack eyebrow="Reminder" title="Schedule & Alerts" />

      <Card style={styles.card}>
        <View style={styles.iconRow}>
          <View style={[styles.iconBox, { backgroundColor: theme.colors.infoSurface }]}>
            <Bell size={20} color={theme.colors.info} />
          </View>
          <View style={styles.meta}>
            <Text style={[styles.taskTitle, { color: theme.colors.textPrimary }]}>
              {task.title}
            </Text>
            <StatusBadge label={`Timezone: ${userProfile?.timezone ?? 'UTC'}`} tone="navy" />
          </View>
        </View>

        <View style={styles.timeRow}>
          <Clock size={16} color={theme.colors.accent} />
          <Text style={[styles.timeText, { color: theme.colors.textSecondary }]}>{formatted}</Text>
        </View>

        {feedback ? (
          <Text style={[styles.feedback, { color: theme.colors.accent }]}>{feedback}</Text>
        ) : null}
      </Card>

      <View style={styles.actions}>
        <PrimaryButton
          label="Remind in 1 Hour"
          onPress={inOneHour}
          loading={updateTask.isPending}
        />
        <SecondaryButton
          label="Tomorrow at 9:00 AM"
          onPress={tomorrowMorning}
          loading={updateTask.isPending}
        />
        <SecondaryButton
          label="Clear Reminder"
          tone="neutral"
          onPress={() => void setReminderOffset(null, 'Reminder cleared.')}
          loading={updateTask.isPending}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.md,
  },
  iconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
    gap: 6,
  },
  taskTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.heading,
    fontSize: TYPOGRAPHY.size.lg,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  timeText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
  },
  feedback: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.sm,
  },
  actions: {
    gap: SPACING.sm,
  },
});

