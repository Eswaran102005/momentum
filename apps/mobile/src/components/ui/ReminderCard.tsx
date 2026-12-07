import { RADII, SPACING, TYPOGRAPHY, type Task } from '@momentum/shared';
import { Bell, ChevronRight } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { StatusBadge } from './StatusBadge';

interface ReminderCardProps {
  task: Task;
  onPress: (task: Task) => void;
}

export function ReminderCard({ task, onPress }: ReminderCardProps) {
  const { theme } = useTheme();
  const targetIso = task.reminderAt ?? task.dueAt;
  const formattedTime = targetIso
    ? new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(targetIso))
    : 'Scheduled';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Reminder: ${task.title}`}
      onPress={() => onPress(task)}
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
        },
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: theme.colors.infoSurface }]}>
        <Bell size={18} color={theme.colors.info} />
      </View>

      <View style={styles.content}>
        <Text numberOfLines={1} style={[styles.title, { color: theme.colors.textPrimary }]}>
          {task.title}
        </Text>
        <View style={styles.meta}>
          <Text style={[styles.time, { color: theme.colors.textSecondary }]}>{formattedTime}</Text>
          <StatusBadge
            label={task.priority}
            tone={task.priority === 'urgent' || task.priority === 'high' ? 'crimson' : 'navy'}
          />
        </View>
      </View>

      <ChevronRight size={18} color={theme.colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADII.card,
    borderWidth: 1,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.md,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  time: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
  },
});

