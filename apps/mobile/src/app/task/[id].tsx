import {
  RADII,
  SPACING,
  TYPOGRAPHY,
  type TaskPriority,
  type TaskStatus,
} from '@momentum/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Bell, Trash2 } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '../../components/ui/AppHeader';
import { Card } from '../../components/ui/Card';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { PrimaryButton } from '../../components/ui/PrimaryButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SecondaryButton } from '../../components/ui/SecondaryButton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { TextField } from '../../components/ui/TextField';
import { useDashboard } from '../../hooks/useDashboard';
import { useDeleteTask, useTasks, useUpdateTask } from '../../hooks/useTasks';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';

const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];
const STATUSES: TaskStatus[] = ['scheduled', 'inbox', 'completed'];

export default function TaskDetailScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const { data: tasksData } = useTasks();
  const { data: dashData } = useDashboard();
  const offlineTasks = useAppStore((s) => s.offlineTasks);

  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();

  const task = useMemo(() => {
    const pool = [
      ...offlineTasks,
      ...(tasksData?.tasks ?? []),
      ...(dashData?.focusTasks ?? []),
      ...(dashData?.upcomingTasks ?? []),
      ...(dashData?.inboxTasks ?? []),
    ];
    return pool.find((t) => t.id === id) ?? null;
  }, [dashData, id, offlineTasks, tasksData?.tasks]);

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('scheduled');
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setNotes(task.notes ?? '');
    setCategory(task.category ?? '');
    setPriority(task.priority);
    setStatus(task.status);
  }, [task]);

  if (!task) {
    return (
      <ScreenContainer>
        <AppHeader showBack title="Task Details" />
        <EmptyState
          title="Task not found"
          description="This task may have been deleted or archived."
          actionLabel="Go Back"
          onAction={() => router.back()}
        />
      </ScreenContainer>
    );
  }

  const handleSave = async () => {
    if (!title.trim()) {
      setError('Task title cannot be empty.');
      return;
    }
    if (task.id.startsWith('offline:')) {
      setError('Offline tasks sync automatically when online; swipe to complete or delete.');
      return;
    }

    try {
      setError(null);
      await updateTask.mutateAsync({
        taskId: task.id,
        patch: {
          title: title.trim(),
          notes: notes.trim() ? notes.trim() : null,
          category: category.trim() ? category.trim() : null,
          priority,
          status,
          baseSyncVersion: task.syncVersion,
          clientUpdatedAt: new Date().toISOString(),
        },
      });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task.');
    }
  };

  const handleDelete = async () => {
    await deleteTask.mutateAsync(task);
    setConfirmDeleteOpen(false);
    router.back();
  };

  return (
    <ScreenContainer>
      <AppHeader
        showBack
        eyebrow="Task Details"
        title="Edit Task"
        rightAction={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reminder details"
            onPress={() =>
              router.push({ pathname: '/reminder/[id]', params: { id: task.id } })
            }
            style={[
              styles.bellBtn,
              {
                backgroundColor: theme.colors.infoSurface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Bell size={18} color={theme.colors.info} />
          </Pressable>
        }
      />

      <View style={styles.badgeRow}>
        <StatusBadge label={`Source: ${task.sourceType}`} tone="navy" />
        <StatusBadge label={`v${task.syncVersion}`} tone="cream" />
      </View>

      <Card style={styles.card}>
        <TextField
          label="Title"
          value={title}
          onChangeText={setTitle}
          error={error ?? undefined}
        />
        <TextField
          label="Notes"
          value={notes}
          onChangeText={setNotes}
          placeholder="Add notes or context"
          multiline
        />
        <TextField
          label="Category"
          value={category}
          onChangeText={setCategory}
          placeholder="e.g., Finance, Home, Work"
        />

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: theme.colors.textSecondary }]}>Status</Text>
          <View style={styles.chipRow}>
            {STATUSES.map((s) => {
              const active = status === s;
              return (
                <Pressable
                  key={s}
                  onPress={() => setStatus(s)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.colors.accent : theme.colors.surfaceSubtle,
                      borderColor: active ? theme.colors.accent : theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      {
                        color: active
                          ? theme.colors.accentContrast
                          : theme.colors.textSecondary,
                      },
                    ]}
                  >
                    {s}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: theme.colors.textSecondary }]}>
            Priority
          </Text>
          <View style={styles.chipRow}>
            {PRIORITIES.map((p) => {
              const active = priority === p;
              return (
                <Pressable
                  key={p}
                  onPress={() => setPriority(p)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active
                        ? theme.colors.accentSurface
                        : theme.colors.surfaceSubtle,
                      borderColor: active ? theme.colors.accent : theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? theme.colors.accent : theme.colors.textSecondary },
                    ]}
                  >
                    {p}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Card>

      <PrimaryButton
        label="Save Changes"
        onPress={() => void handleSave()}
        loading={updateTask.isPending}
      />

      <SecondaryButton
        label="Delete Task"
        tone="danger"
        icon={<Trash2 size={16} color={theme.colors.danger} />}
        onPress={() => setConfirmDeleteOpen(true)}
      />

      <ConfirmationDialog
        visible={confirmDeleteOpen}
        title="Delete this task?"
        message={`"${task.title}" will be removed from your tasks.`}
        confirmLabel="Delete Task"
        destructive
        loading={deleteTask.isPending}
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  bellBtn: {
    width: 42,
    height: 42,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  card: {
    gap: SPACING.md,
  },
  section: {
    gap: SPACING.xs,
  },
  sectionLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  chip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  chipText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.xs,
    textTransform: 'capitalize',
  },
});

