import { RADII, SPACING, TYPOGRAPHY, type Task, type TaskPriority } from '@momentum/shared';
import { useRouter } from 'expo-router';
import { Calendar, Clock, Plus } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { TaskCard } from '../../components/tasks/TaskCard';
import { AppHeader } from '../../components/ui/AppHeader';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { AnimatedEntrance, AnimatedPressableScale } from '../../components/ui/MotionPrimitives';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useDeleteTask, useTasks, useToggleTaskCompletion } from '../../hooks/useTasks';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';

const PRIORITY_FILTERS: { label: string; value: TaskPriority | 'all' }[] = [
  { label: 'All Priorities', value: 'all' },
  { label: 'Urgent', value: 'urgent' },
  { label: 'High', value: 'high' },
  { label: 'Medium', value: 'medium' },
  { label: 'Low', value: 'low' },
];

function buildWeekDays(): { key: string; weekday: string; dayNum: string; isToday: boolean }[] {
  const days = [];
  const today = new Date();
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    days.push({
      key,
      weekday: new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(d),
      dayNum: String(d.getDate()),
      isToday: i === 0,
    });
  }
  return days;
}

export default function PlanScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const weekDays = useMemo(() => buildWeekDays(), []);
  const [selectedDay, setSelectedDay] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');

  const offlineTasks = useAppStore((s) => s.offlineTasks);
  const { data, isLoading, isRefetching, refetch } = useTasks();
  const toggleTask = useToggleTaskCompletion();
  const deleteTask = useDeleteTask();

  const allTasks = useMemo(() => {
    const merged = [...offlineTasks, ...(data?.tasks ?? [])];
    return merged.filter((t) => t.status !== 'archived' && t.status !== 'completed');
  }, [data?.tasks, offlineTasks]);

  const filteredTasks = useMemo(() => {
    return allTasks
      .filter((t) => {
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (selectedDay === 'all') return true;
        const taskDay = (t.dueAt ?? t.reminderAt)?.slice(0, 10);
        if (!taskDay) return selectedDay === weekDays[0]?.key;
        return taskDay === selectedDay;
      })
      .sort((a, b) => {
        const aTime = a.dueAt ?? a.reminderAt ?? a.createdAt;
        const bTime = b.dueAt ?? b.reminderAt ?? b.createdAt;
        return aTime.localeCompare(bTime);
      });
  }, [allTasks, priorityFilter, selectedDay, weekDays]);

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          tintColor={theme.colors.accent}
        />
      }
    >
      <AnimatedEntrance delay={0}>
        <AppHeader
          eyebrow="Schedule & Timeline"
          title="Plan"
          subtitle="Organize your week with clarity and priority focus."
          rightAction={
            <View style={styles.headerActions}>
              <AnimatedPressableScale
                accessibilityRole="button"
                accessibilityLabel="Open full calendar"
                onPress={() => router.push('/calendar')}
                style={[
                  styles.iconBtn,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Calendar size={18} color={theme.colors.info} />
              </AnimatedPressableScale>
              <AnimatedPressableScale
                accessibilityRole="button"
                accessibilityLabel="New planned task"
                onPress={() => router.push('/task/new')}
                style={[styles.iconBtn, { backgroundColor: theme.colors.accent, borderColor: theme.colors.accent }]}
              >
                <Plus size={18} color={theme.colors.accentContrast} />
              </AnimatedPressableScale>
            </View>
          }
        />
      </AnimatedEntrance>

      <AnimatedEntrance delay={60}>
        <Card style={styles.weekCard}>
        <View style={styles.weekHeader}>
          <Text style={[styles.weekLabel, { color: theme.colors.textSecondary }]}>
            7-Day Horizon
          </Text>
          <Pressable onPress={() => setSelectedDay('all')}>
            <Text
              style={[
                styles.showAllLink,
                {
                  color:
                    selectedDay === 'all' ? theme.colors.accent : theme.colors.info,
                },
              ]}
            >
              {selectedDay === 'all' ? 'Showing all days' : 'Show all days'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.daysRow}>
          {weekDays.map((day) => {
            const active = selectedDay === day.key;
            return (
              <Pressable
                key={day.key}
                onPress={() => setSelectedDay(active ? 'all' : day.key)}
                style={[
                  styles.dayCell,
                  {
                    backgroundColor: active
                      ? theme.colors.accent
                      : day.isToday
                        ? theme.colors.surfaceCream
                        : 'transparent',
                    borderColor: active
                      ? theme.colors.accent
                      : day.isToday
                        ? theme.colors.border
                        : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dayWeekday,
                    { color: active ? theme.colors.accentContrast : theme.colors.textMuted },
                  ]}
                >
                  {day.weekday}
                </Text>
                <Text
                  style={[
                    styles.dayNum,
                    { color: active ? theme.colors.accentContrast : theme.colors.textPrimary },
                  ]}
                >
                  {day.dayNum}
                </Text>
              </Pressable>
            );
          })}
        </View>
        </Card>
      </AnimatedEntrance>

      <AnimatedEntrance delay={110}>
        <View style={styles.priorityRow}>
        {PRIORITY_FILTERS.map((p) => {
          const active = priorityFilter === p.value;
          return (
            <Pressable
              key={p.value}
              onPress={() => setPriorityFilter(p.value)}
              style={[
                styles.priorityChip,
                {
                  backgroundColor: active ? theme.colors.infoSurface : theme.colors.surface,
                  borderColor: active ? theme.colors.info : theme.colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.priorityText,
                  { color: active ? theme.colors.info : theme.colors.textSecondary },
                ]}
              >
                {p.label}
              </Text>
            </Pressable>
          );
        })}
        </View>
      </AnimatedEntrance>

      {isLoading && !data ? (
        <LoadingSkeleton rows={3} />
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          title="Nothing scheduled for this view"
          description="Tap + to schedule a new task or select another day."
          actionLabel="Schedule Task"
          onAction={() => router.push('/task/new')}
        />
      ) : (
        <View style={styles.timeline}>
          {filteredTasks.map((task: Task, idx) => {
            const dateLabel = task.dueAt
              ? new Intl.DateTimeFormat(undefined, {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                }).format(new Date(task.dueAt))
              : 'Today';

            return (
              <AnimatedEntrance key={task.id} delay={Math.min(idx * 45, 225)} offsetY={10}>
                <View style={styles.timelineItem}>
                  <View style={styles.timelineMeta}>
                    <View style={styles.timeBadgeRow}>
                      <Clock size={12} color={theme.colors.info} />
                      <Text style={[styles.timelineDate, { color: theme.colors.info }]}>
                        {dateLabel}
                      </Text>
                    </View>
                    {task.reminderAt ? <StatusBadge label="Reminder set" tone="pink" dot /> : null}
                  </View>

                  <TaskCard
                    task={task}
                    onToggle={(t) => toggleTask.mutate({ task: t })}
                    onDelete={(t) => deleteTask.mutate(t)}
                    onPress={(t) =>
                      router.push({ pathname: '/task/[id]', params: { id: t.id } })
                    }
                    disabled={toggleTask.isPending || deleteTask.isPending}
                  />
                </View>
              </AnimatedEntrance>
            );
          })}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekCard: {
    gap: SPACING.sm,
  },
  weekHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weekLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  showAllLink: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.xs,
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  dayCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderRadius: RADII.md,
    borderWidth: 1,
    gap: 4,
  },
  dayWeekday: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: 11,
  },
  dayNum: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.md,
  },
  priorityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  priorityChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  priorityText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.xs,
  },
  timeline: {
    gap: SPACING.md,
  },
  timelineItem: {
    gap: SPACING.xs,
  },
  timelineMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  timeBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timelineDate: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.xs,
  },
});

