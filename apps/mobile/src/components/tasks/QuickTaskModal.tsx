import {
  CreateTaskRequestSchema,
  RADII,
  SPACING,
  TYPOGRAPHY,
  type TaskPriority,
  type TaskStatus,
} from '@momentum/shared';
import { X } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useCreateTask } from '../../hooks/useTasks';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { TextField } from '../ui/TextField';

interface QuickTaskModalProps {
  visible: boolean;
  onClose: () => void;
}

const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];

export function QuickTaskModal({ visible, onClose }: QuickTaskModalProps) {
  const { theme } = useTheme();
  const createTask = useCreateTask();

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('scheduled');
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    const parsed = CreateTaskRequestSchema.safeParse({
      title,
      notes: notes.trim() ? notes.trim() : null,
      priority,
      status,
      dueAt: null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please enter a valid task title');
      return;
    }

    try {
      setError(null);
      await createTask.mutateAsync(parsed.data);
      setTitle('');
      setNotes('');
      setPriority('medium');
      setStatus('scheduled');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.background,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={styles.header}>
            <Text style={[styles.heading, { color: theme.colors.textPrimary }]}>New Task</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close modal"
              onPress={onClose}
              hitSlop={8}
            >
              <X size={20} color={theme.colors.textMuted} />
            </Pressable>
          </View>

          <TextField
            label="What needs to move forward?"
            placeholder="e.g., Renew passport before Friday"
            value={title}
            onChangeText={setTitle}
            autoFocus
            error={error ?? undefined}
          />

          <TextField
            label="Notes (optional)"
            placeholder="Context, reference number, or next step"
            value={notes}
            onChangeText={setNotes}
            multiline
          />

          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: theme.colors.textSecondary }]}>
              Destination
            </Text>
            <View style={styles.chipRow}>
              {(['scheduled', 'inbox'] as const).map((option) => {
                const active = status === option;
                return (
                  <Pressable
                    key={option}
                    onPress={() => setStatus(option)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active
                          ? theme.colors.accentSurface
                          : theme.colors.surface,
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
                      {option === 'scheduled' ? "Today's Focus" : 'Inbox Review'}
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
              {PRIORITIES.map((item) => {
                const active = priority === item;
                return (
                  <Pressable
                    key={item}
                    onPress={() => setPriority(item)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active
                          ? theme.colors.accentSurface
                          : theme.colors.surface,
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
                      {item}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Button
            label="Save Task"
            onPress={handleSave}
            loading={createTask.isPending}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 21, 19, 0.45)',
    justifyContent: 'flex-end',
    padding: SPACING.md,
  },
  sheet: {
    borderRadius: RADII.cardLarge,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heading: {
    fontFamily: TYPOGRAPHY.fontFamily.heading,
    fontSize: TYPOGRAPHY.size.lg,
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

