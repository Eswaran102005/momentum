import { RADII, SPACING, TYPOGRAPHY, type Task } from '@momentum/shared';
import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TaskCard } from '../components/tasks/TaskCard';
import { AppHeader } from '../components/ui/AppHeader';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { ScreenContainer } from '../components/ui/ScreenContainer';
import { useDeleteTask, useTasks, useToggleTaskCompletion } from '../hooks/useTasks';
import { useTheme } from '../theme/ThemeProvider';

function buildUpcomingDays(count = 14) {
  const days: { key: string; day: number; weekday: string; month: string }[] = [];
  const base = new Date();
  for (let i = 0; i < count; i += 1) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    days.push({
      key: d.toISOString().slice(0, 10),
      day: d.getDate(),
      weekday: new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(d),
      month: new Intl.DateTimeFormat(undefined, { month: 'short' }).format(d),
    });
  }
  return days;
}

export default function CalendarDetailScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const days = useMemo(() => buildUpcomingDays(14), []);
  const [selectedKey, setSelectedKey] = useState(days[0]?.key ?? '');

  const { data } = useTasks();
  const toggleTask = useToggleTaskCompletion();
  const deleteTask = useDeleteTask();

  const dayTasks = useMemo(() => {
    const todayKey = days[0]?.key;
    return (data?.tasks ?? []).filter((t: Task) => {
      if (t.status === 'archived') return false;
      const key = (t.dueAt ?? t.reminderAt)?.slice(0, 10);
      if (!key) return selectedKey === todayKey && t.status === 'scheduled';
      return key === selectedKey;
    });
  }, [data?.tasks, days, selectedKey]);

  return (
    <ScreenContainer>
      <AppHeader
        showBack
        eyebrow="Calendar"
        title="Agenda & Dates"
        rightAction={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add task for selected date"
            onPress={() =>
              router.push({ pathname: '/task/new', params: { date: selectedKey } })
            }
            style={[styles.addBtn, { backgroundColor: theme.colors.accent }]}
          >
            <Plus size={18} color={theme.colors.accentContrast} />
          </Pressable>
        }
      />

      <Card style={styles.gridCard}>
        <Text style={[styles.gridTitle, { color: theme.colors.textSecondary }]}>
          Next 14 Days
        </Text>
        <View style={styles.grid}>
          {days.map((item) => {
            const active = selectedKey === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setSelectedKey(item.key)}
                style={[
                  styles.cell,
                  {
                    backgroundColor: active ? theme.colors.accent : theme.colors.surfaceSubtle,
                    borderColor: active ? theme.colors.accent : theme.colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.cellMonth,
                    { color: active ? theme.colors.accentContrast : theme.colors.textMuted },
                  ]}
                >
                  {item.weekday}
                </Text>
                <Text
                  style={[
                    styles.cellDay,
                    { color: active ? theme.colors.accentContrast : theme.colors.textPrimary },
                  ]}
                >
                  {item.day}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Text style={[styles.agendaHeading, { color: theme.colors.textPrimary }]}>
        Agenda for {selectedKey}
      </Text>

      {dayTasks.length === 0 ? (
        <EmptyState
          title="No tasks scheduled for this date"
          description="Tap + to schedule something on this day."
          actionLabel="Schedule Task"
          onAction={() =>
            router.push({ pathname: '/task/new', params: { date: selectedKey } })
          }
        />
      ) : (
        <View style={styles.list}>
          {dayTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              onToggle={(t) => toggleTask.mutate({ task: t })}
              onDelete={(t) => deleteTask.mutate(t)}
              onPress={(t) =>
                router.push({ pathname: '/task/[id]', params: { id: t.id } })
              }
            />
          ))}
        </View>
      )}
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
  gridCard: {
    gap: SPACING.sm,
  },
  gridTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  cell: {
    width: '13%',
    minWidth: 42,
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderRadius: RADII.md,
    borderWidth: 1,
    gap: 2,
  },
  cellMonth: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: 10,
  },
  cellDay: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.sm,
  },
  agendaHeading: {
    fontFamily: TYPOGRAPHY.fontFamily.heading,
    fontSize: TYPOGRAPHY.size.md,
  },
  list: {
    gap: SPACING.sm,
  },
});

