import { RADII, SPACING, TYPOGRAPHY, type Task } from '@momentum/shared';
import { useRouter } from 'expo-router';
import { ArrowUpRight, Bell, CalendarDays, Plus, Sparkles } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { TaskCard } from '../../components/tasks/TaskCard';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { AnimatedEntrance, AnimatedPressableScale } from '../../components/ui/MotionPrimitives';
import { ProgressCard } from '../../components/ui/ProgressCard';
import { ReminderCard } from '../../components/ui/ReminderCard';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { StateView } from '../../components/ui/StateView';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useCaptures } from '../../hooks/useCaptures';
import { useDashboard } from '../../hooks/useDashboard';
import { useDeleteTask, useToggleTaskCompletion } from '../../hooks/useTasks';
import { useAuth } from '../../services/AuthProvider';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { sessionError, refreshSession } = useAuth();
  const userProfile = useAppStore((s) => s.userProfile);
  const offlineTasks = useAppStore((s) => s.offlineTasks);
  const [activityExpanded, setActivityExpanded] = useState(true);

  const { data, isLoading, isRefetching, error, refetch } = useDashboard();
  const { data: capturesData } = useCaptures();
  const toggleTask = useToggleTaskCompletion();
  const deleteTask = useDeleteTask();

  const formattedDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(userProfile?.locale ?? undefined, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      }).format(new Date());
    } catch {
      return new Date().toDateString();
    }
  }, [userProfile?.locale]);

  const firstName = (data?.user.displayName ?? userProfile?.displayName ?? 'there').split(' ')[0];

  const offlineFocus = offlineTasks.filter((t) => t.status === 'scheduled');
  const offlineInbox = offlineTasks.filter((t) => t.status === 'inbox');
  const offlineDoneCount = offlineTasks.filter((t) => t.status === 'completed').length;

  const focusTasks = [...offlineFocus, ...(data?.focusTasks ?? [])];
  const upcomingTasks = data?.upcomingTasks ?? [];
  const inboxTasks = [...offlineInbox, ...(data?.inboxTasks ?? [])];

  const reminderTasks = useMemo(
    () =>
      [...focusTasks, ...upcomingTasks]
        .filter((t) => t.reminderAt !== null || t.dueAt !== null)
        .slice(0, 3),
    [focusTasks, upcomingTasks]
  );

  const recentCaptures = (capturesData?.captures ?? []).slice(0, 3);
  const pendingReviewCount = recentCaptures.filter((c) => c.status === 'pending_review').length;

  const summary = {
    todayCount: (data?.summary.todayCount ?? 0) + offlineFocus.length,
    upcomingCount: data?.summary.upcomingCount ?? upcomingTasks.length,
    inboxCount: (data?.summary.inboxCount ?? 0) + offlineInbox.length,
    completedTodayCount: (data?.summary.completedTodayCount ?? 0) + offlineDoneCount,
  };

  const handleToggle = (task: Task) => {
    toggleTask.mutate({ task });
  };

  const handleDelete = (task: Task) => {
    deleteTask.mutate(task);
  };

  const openTaskDetail = (task: Task) => {
    router.push({ pathname: '/task/[id]', params: { id: task.id } });
  };

  const openReminderDetail = (task: Task) => {
    router.push({ pathname: '/reminder/[id]', params: { id: task.id } });
  };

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
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={[styles.dateText, { color: theme.colors.textMuted }]}>{formattedDate}</Text>
            <Text style={[styles.greeting, { color: theme.colors.textPrimary }]}>
              {getGreeting()}, {firstName}
            </Text>
          </View>
          <AnimatedPressableScale
            accessibilityRole="button"
            accessibilityLabel="Create new task"
            onPress={() => router.push('/task/new')}
            style={[styles.addCircle, { backgroundColor: theme.colors.accent }]}
          >
            <Plus size={20} color={theme.colors.accentContrast} />
          </AnimatedPressableScale>
        </View>
      </AnimatedEntrance>

      <AnimatedEntrance delay={60}>
        <AnimatedPressableScale
          accessibilityRole="button"
          accessibilityLabel="Open Smart Capture"
          onPress={() => router.push('/capture')}
          style={[
            styles.captureBar,
            {
              backgroundColor: theme.colors.surfaceCream,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <View style={[styles.captureIcon, { backgroundColor: theme.colors.accent }]}>
            <Sparkles size={16} color={theme.colors.accentContrast} />
          </View>
          <View style={styles.captureCopy}>
            <Text style={[styles.captureTitle, { color: theme.colors.textPrimary }]}>
              Quick Smart Capture
            </Text>
            <Text style={[styles.captureSubtitle, { color: theme.colors.textSecondary }]}>
              Voice, text, photo, or PDF with AI review
            </Text>
          </View>
          {pendingReviewCount > 0 ? (
            <StatusBadge label={`${pendingReviewCount} ready`} tone="pink" dot />
          ) : (
            <ArrowUpRight size={18} color={theme.colors.accent} />
          )}
        </AnimatedPressableScale>
      </AnimatedEntrance>

      <AnimatedEntrance delay={120}>
        <ProgressCard
          todayCount={summary.todayCount}
          upcomingCount={summary.upcomingCount}
          inboxCount={summary.inboxCount}
          completedCount={summary.completedTodayCount}
        />
      </AnimatedEntrance>

      {sessionError ? (
        <StateView
          kind="error"
          title="Session verification needed"
          description={sessionError}
          actionLabel="Retry Verification"
          onAction={() => void refreshSession()}
        />
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
          Today&apos;s Focus
        </Text>
        <Pressable onPress={() => router.push('/(tabs)/plan')} style={styles.seeAll}>
          <CalendarDays size={14} color={theme.colors.info} />
          <Text style={[styles.seeAllText, { color: theme.colors.info }]}>Plan</Text>
        </Pressable>
      </View>

      {isLoading && !data && offlineTasks.length === 0 ? (
        <LoadingSkeleton rows={3} />
      ) : error && !data && offlineTasks.length === 0 ? (
        <StateView
          kind="error"
          title="Unable to load dashboard"
          description={error instanceof Error ? error.message : 'Please try again.'}
          actionLabel="Retry"
          onAction={() => void refetch()}
        />
      ) : focusTasks.length === 0 && upcomingTasks.length === 0 && inboxTasks.length === 0 ? (
        <EmptyState
          title="Your focus board is clear"
          description="Add a task with + or capture a note, voice memo, photo, or PDF."
          actionLabel="Open Smart Capture"
          onAction={() => router.push('/capture')}
        />
      ) : (
        <View style={styles.listStack}>
          {focusTasks.length > 0 ? (
            <Text style={[styles.swipeHint, { color: theme.colors.textMuted }]}>
              Swipe right to complete • Swipe left to delete • Tap to edit
            </Text>
          ) : null}
          {focusTasks.map((task, idx) => (
            <AnimatedEntrance key={task.id} delay={Math.min(idx * 45, 225)} offsetY={10}>
              <TaskCard
                task={task}
                onToggle={handleToggle}
                onDelete={handleDelete}
                onPress={openTaskDetail}
                disabled={toggleTask.isPending || deleteTask.isPending}
              />
            </AnimatedEntrance>
          ))}
        </View>
      )}

      {reminderTasks.length > 0 ? (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <View style={styles.titleWithIcon}>
              <Bell size={16} color={theme.colors.info} />
              <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
                Upcoming Reminders
              </Text>
            </View>
            <Pressable onPress={() => router.push('/calendar')} style={styles.seeAll}>
              <Text style={[styles.seeAllText, { color: theme.colors.accent }]}>Calendar</Text>
              <ArrowUpRight size={14} color={theme.colors.accent} />
            </Pressable>
          </View>
          <View style={styles.listStack}>
            {reminderTasks.map((task) => (
              <ReminderCard key={`rem-${task.id}`} task={task} onPress={openReminderDetail} />
            ))}
          </View>
        </View>
      ) : null}

      {upcomingTasks.length > 0 ? (
        <View style={styles.sectionBlock}>
          <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>Upcoming</Text>
          <View style={styles.listStack}>
            {upcomingTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                onToggle={handleToggle}
                onDelete={handleDelete}
                onPress={openTaskDetail}
                disabled={toggleTask.isPending || deleteTask.isPending}
              />
            ))}
          </View>
        </View>
      ) : null}

      {inboxTasks.length > 0 ? (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
              Inbox Review
            </Text>
            <Pressable onPress={() => router.push('/(tabs)/inbox')} style={styles.seeAll}>
              <Text style={[styles.seeAllText, { color: theme.colors.accent }]}>Open Inbox</Text>
              <ArrowUpRight size={14} color={theme.colors.accent} />
            </Pressable>
          </View>
          <View style={styles.listStack}>
            {inboxTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                onToggle={handleToggle}
                onDelete={handleDelete}
                onPress={openTaskDetail}
                disabled={toggleTask.isPending || deleteTask.isPending}
              />
            ))}
          </View>
        </View>
      ) : null}

      {recentCaptures.length > 0 ? (
        <View style={styles.sectionBlock}>
          <Pressable
            onPress={() => setActivityExpanded((prev) => !prev)}
            style={styles.sectionHeader}
          >
            <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
              Recent Activity
            </Text>
            <Text style={[styles.seeAllText, { color: theme.colors.textMuted }]}>
              {activityExpanded ? 'Hide' : 'Show'}
            </Text>
          </Pressable>
          {activityExpanded ? (
            <Card style={styles.activityCard}>
              {recentCaptures.map((cap, idx) => (
                <Pressable
                  key={cap.id}
                  onPress={() => router.push('/(tabs)/inbox')}
                  style={[
                    styles.activityRow,
                    idx < recentCaptures.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: theme.colors.border,
                      paddingBottom: SPACING.sm,
                    },
                  ]}
                >
                  <View style={styles.activityText}>
                    <Text
                      numberOfLines={1}
                      style={[styles.activityTitle, { color: theme.colors.textPrimary }]}
                    >
                      {cap.summary ?? cap.rawText ?? cap.fileName ?? 'Smart Capture'}
                    </Text>
                    <Text style={[styles.activityMeta, { color: theme.colors.textMuted }]}>
                      {cap.sourceType} capture • {cap.suggestions.length} suggestion(s)
                    </Text>
                  </View>
                  <StatusBadge
                    label={cap.status.replace('_', ' ')}
                    tone={
                      cap.status === 'confirmed'
                        ? 'success'
                        : cap.status === 'pending_review'
                          ? 'crimson'
                          : 'neutral'
                    }
                  />
                </Pressable>
              ))}
            </Card>
          ) : null}
        </View>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.xs,
  },
  headerText: {
    gap: 2,
    flex: 1,
  },
  dateText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.9,
  },
  greeting: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.xl,
    lineHeight: TYPOGRAPHY.lineHeight.xl,
  },
  addCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captureBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADII.cardLarge,
    borderWidth: 1,
  },
  captureIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captureCopy: {
    flex: 1,
    gap: 2,
  },
  captureTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.md,
  },
  captureSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.xs,
  },
  titleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  sectionTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.heading,
    fontSize: TYPOGRAPHY.size.lg,
  },
  seeAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  seeAllText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.sm,
  },
  sectionBlock: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  listStack: {
    gap: SPACING.sm,
  },
  swipeHint: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
  },
  activityCard: {
    gap: SPACING.sm,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  activityText: {
    flex: 1,
    gap: 2,
  },
  activityTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
  },
  activityMeta: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
    textTransform: 'capitalize',
  },
});
