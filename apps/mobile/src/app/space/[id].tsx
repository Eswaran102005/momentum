import { RADII, SPACING, TYPOGRAPHY } from '@momentum/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Plus, Trash2, Users } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '../../components/ui/AppHeader';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Card } from '../../components/ui/Card';
import { ConfirmationDialog } from '../../components/ui/ConfirmationDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { PrimaryButton } from '../../components/ui/PrimaryButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SecondaryButton } from '../../components/ui/SecondaryButton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { TextField } from '../../components/ui/TextField';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';

export default function SpaceDetailScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const sharedSpaces = useAppStore((s) => s.sharedSpaces);
  const addSharedSpaceTask = useAppStore((s) => s.addSharedSpaceTask);
  const toggleSharedSpaceTask = useAppStore((s) => s.toggleSharedSpaceTask);
  const deleteSharedSpace = useAppStore((s) => s.deleteSharedSpace);

  const space = sharedSpaces.find((s) => s.id === id) ?? null;

  const [sheetOpen, setSheetOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [assignee, setAssignee] = useState('You');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  if (!space) {
    return (
      <ScreenContainer>
        <AppHeader showBack title="Shared Space" />
        <EmptyState
          title="Space not found"
          description="This shared space may have been removed."
          actionLabel="Go Back"
          onAction={() => router.back()}
        />
      </ScreenContainer>
    );
  }

  const handleAddTask = () => {
    if (!taskTitle.trim()) return;
    addSharedSpaceTask(space.id, taskTitle, assignee);
    setTaskTitle('');
    setSheetOpen(false);
  };

  const handleDeleteSpace = () => {
    deleteSharedSpace(space.id);
    setConfirmDeleteOpen(false);
    router.back();
  };

  return (
    <ScreenContainer>
      <AppHeader
        showBack
        eyebrow="Shared Space"
        title={space.name}
        subtitle={space.description || undefined}
        rightAction={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add shared task"
            onPress={() => setSheetOpen(true)}
            style={[styles.addBtn, { backgroundColor: theme.colors.accent }]}
          >
            <Plus size={18} color={theme.colors.accentContrast} />
          </Pressable>
        }
      />

      <Card style={styles.membersCard}>
        <View style={styles.membersTop}>
          <Users size={16} color={theme.colors.info} />
          <Text style={[styles.sectionLabel, { color: theme.colors.textSecondary }]}>
            Members ({space.members.length})
          </Text>
        </View>
        <View style={styles.memberRow}>
          {space.members.map((m) => (
            <StatusBadge key={m.id} label={`${m.name} • ${m.role}`} tone="navy" />
          ))}
        </View>
      </Card>

      <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
        Group Tasks ({space.tasks.length})
      </Text>

      {space.tasks.length === 0 ? (
        <EmptyState
          title="No group tasks yet"
          description="Add tasks and assign owners inside this space."
          actionLabel="Add Group Task"
          onAction={() => setSheetOpen(true)}
        />
      ) : (
        <View style={styles.taskList}>
          {space.tasks.map((task) => (
            <Pressable
              key={task.id}
              onPress={() => toggleSharedSpaceTask(space.id, task.id)}
              style={[
                styles.taskRow,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: task.completed ? theme.colors.accent : theme.colors.border,
                    backgroundColor: task.completed ? theme.colors.accent : 'transparent',
                  },
                ]}
              >
                {task.completed ? (
                  <Check size={14} color={theme.colors.accentContrast} strokeWidth={2.5} />
                ) : null}
              </View>
              <View style={styles.taskCopy}>
                <Text
                  style={[
                    styles.taskTitle,
                    {
                      color: task.completed ? theme.colors.textMuted : theme.colors.textPrimary,
                      textDecorationLine: task.completed ? 'line-through' : 'none',
                    },
                  ]}
                >
                  {task.title}
                </Text>
                <Text style={[styles.assignee, { color: theme.colors.textMuted }]}>
                  Assigned to {task.assigneeName}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}

      <SecondaryButton
        label="Delete Shared Space"
        tone="danger"
        icon={<Trash2 size={16} color={theme.colors.danger} />}
        onPress={() => setConfirmDeleteOpen(true)}
      />

      <BottomSheet
        visible={sheetOpen}
        title="Add Group Task"
        onClose={() => setSheetOpen(false)}
      >
        <TextField
          label="Task"
          placeholder="e.g., Pick up groceries"
          value={taskTitle}
          onChangeText={setTaskTitle}
          autoFocus
        />
        <TextField
          label="Assignee"
          placeholder="e.g., You"
          value={assignee}
          onChangeText={setAssignee}
        />
        <PrimaryButton label="Add Task" onPress={handleAddTask} />
      </BottomSheet>

      <ConfirmationDialog
        visible={confirmDeleteOpen}
        title="Delete Shared Space?"
        message={`"${space.name}" and its local group tasks will be deleted.`}
        confirmLabel="Delete Space"
        destructive
        onConfirm={handleDeleteSpace}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  addBtn: {
    width: 42,
    height: 42,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  membersCard: {
    gap: SPACING.sm,
  },
  membersTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  sectionLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  memberRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  sectionTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.heading,
    fontSize: TYPOGRAPHY.size.lg,
  },
  taskList: {
    gap: SPACING.sm,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADII.card,
    borderWidth: 1,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskCopy: {
    flex: 1,
    gap: 2,
  },
  taskTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.md,
  },
  assignee: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
  },
});

