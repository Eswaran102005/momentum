import {
  CreateTaskRequestSchema,
  RADII,
  SPACING,
  TYPOGRAPHY,
  type TaskPriority,
  type TaskStatus,
} from '@momentum/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '../../components/ui/AppHeader';
import { Card } from '../../components/ui/Card';
import { PrimaryButton } from '../../components/ui/PrimaryButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { TextField } from '../../components/ui/TextField';
import { useCreateTask } from '../../hooks/useTasks';
import { useTheme } from '../../theme/ThemeProvider';

const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];

export default function NewTaskScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string }>();
  const createTask = useCreateTask();

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('scheduled');
  const [schedulePreset, setSchedulePreset] = useState<'today' | 'tomorrow' | 'none'>(
    params.date ? 'today' : 'none'
  );
  const [error, setError] = useState<string | null>(null);

  const computeDueIso = (): string | null => {
    if (params.date && schedulePreset === 'today') {
      return new Date(`${params.date}T09:00:00.000Z`).toISOString();
    }
    if (schedulePreset === 'today') {
      return new Date().toISOString();
    }
    if (schedulePreset === 'tomorrow') {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
      return d.toISOString();
    }
    return null;
  };

  const handleSave = async () => {
    const dueIso = status === 'scheduled' ? computeDueIso() : null;
    const parsed = CreateTaskRequestSchema.safeParse({
      title,
      notes: notes.trim() ? notes.trim() : null,
      category: category.trim() ? category.trim() : null,
      priority,
      status,
      dueAt: dueIso,
      reminderAt: dueIso,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid task title.');
      return;
    }

    try {
      setError(null);
      await createTask.mutateAsync(parsed.data);
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task.');
    }
  };

  return (
    <ScreenContainer>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.stack}>
          <AppHeader showBack eyebrow="New Item" title="Create Task" />

          <Card style={styles.formCard}>
            <TextField
              label="Task title"
              placeholder="e.g., Renew driver's license"
              value={title}
              onChangeText={setTitle}
              autoFocus
              error={error ?? undefined}
            />

            <TextField
              label="Notes (optional)"
              placeholder="Context, reference links, or next step"
              value={notes}
              onChangeText={setNotes}
              multiline
            />

            <TextField
              label="Category (optional)"
              placeholder="e.g., Personal, Finance, Work"
              value={category}
              onChangeText={setCategory}
            />

            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: theme.colors.textSecondary }]}>
                Destination
              </Text>
              <View style={styles.chipRow}>
                {(['scheduled', 'inbox'] as const).map((opt) => {
                  const active = status === opt;
                  return (
                    <Pressable
                      key={opt}
                      onPress={() => setStatus(opt)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active
                            ? theme.colors.accent
                            : theme.colors.surfaceSubtle,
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
                        {opt === 'scheduled' ? "Today's Focus" : 'Inbox'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {status === 'scheduled' ? (
              <View style={styles.section}>
                <Text style={[styles.sectionLabel, { color: theme.colors.textSecondary }]}>
                  Schedule
                </Text>
                <View style={styles.chipRow}>
                  {[
                    { label: params.date ? params.date : 'Today', value: 'today' as const },
                    { label: 'Tomorrow 9 AM', value: 'tomorrow' as const },
                    { label: 'Anytime', value: 'none' as const },
                  ].map((opt) => {
                    const active = schedulePreset === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        onPress={() => setSchedulePreset(opt.value)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active
                              ? theme.colors.infoSurface
                              : theme.colors.surfaceSubtle,
                            borderColor: active ? theme.colors.info : theme.colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: active ? theme.colors.info : theme.colors.textSecondary },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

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
            label="Save Task"
            onPress={() => void handleSave()}
            loading={createTask.isPending}
          />
        </View>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: SPACING.md,
  },
  formCard: {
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

