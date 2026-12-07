import { RADII, SPACING, TYPOGRAPHY, type CaptureItem, type Task } from '@momentum/shared';
import { useRouter } from 'expo-router';
import { Sparkles } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { CaptureReviewModal } from '../../components/capture/CaptureReviewModal';
import { TaskCard } from '../../components/tasks/TaskCard';
import { AppHeader } from '../../components/ui/AppHeader';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { AnimatedEntrance, AnimatedPressableScale } from '../../components/ui/MotionPrimitives';
import { PrimaryButton } from '../../components/ui/PrimaryButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SearchBar } from '../../components/ui/SearchBar';
import { SecondaryButton } from '../../components/ui/SecondaryButton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useCaptures } from '../../hooks/useCaptures';
import { useDeleteTask, useTasks, useToggleTaskCompletion } from '../../hooks/useTasks';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';

type InboxFilter = 'all' | 'pending_ai' | 'tasks' | 'offline';

const FILTERS: { label: string; value: InboxFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'AI Pending', value: 'pending_ai' },
  { label: 'Inbox Tasks', value: 'tasks' },
  { label: 'Offline', value: 'offline' },
];

export default function InboxScreen() {
  const { theme } = useTheme();
  const router = useRouter();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [reviewCapture, setReviewCapture] = useState<CaptureItem | null>(null);

  const offlineTasks = useAppStore((s) => s.offlineTasks);
  const offlineCaptures = useAppStore((s) => s.offlineCaptures);
  const removeOfflineCapture = useAppStore((s) => s.removeOfflineCapture);

  const {
    data: capturesData,
    isLoading: capturesLoading,
    isRefetching: capturesRefetching,
    refetch: refetchCaptures,
  } = useCaptures();
  const {
    data: tasksData,
    isLoading: tasksLoading,
    isRefetching: tasksRefetching,
    refetch: refetchTasks,
  } = useTasks('inbox');

  const toggleTask = useToggleTaskCompletion();
  const deleteTask = useDeleteTask();

  const q = search.trim().toLowerCase();

  const pendingCaptures = useMemo(
    () =>
      (capturesData?.captures ?? []).filter((c) => {
        if (c.status !== 'pending_review') return false;
        if (!q) return true;
        return (
          (c.summary ?? '').toLowerCase().includes(q) ||
          (c.rawText ?? '').toLowerCase().includes(q) ||
          (c.fileName ?? '').toLowerCase().includes(q)
        );
      }),
    [capturesData?.captures, q]
  );

  const inboxTasks = useMemo(() => {
    const merged = [...offlineTasks.filter((t) => t.status === 'inbox'), ...(tasksData?.tasks ?? [])];
    if (!q) return merged;
    return merged.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.notes ?? '').toLowerCase().includes(q) ||
        (t.category ?? '').toLowerCase().includes(q)
    );
  }, [offlineTasks, q, tasksData?.tasks]);

  const filteredOfflineCaptures = useMemo(() => {
    if (!q) return offlineCaptures;
    return offlineCaptures.filter(
      (c) =>
        (c.rawText ?? '').toLowerCase().includes(q) ||
        (c.fileName ?? '').toLowerCase().includes(q)
    );
  }, [offlineCaptures, q]);

  const showPendingAi = filter === 'all' || filter === 'pending_ai';
  const showTasks = filter === 'all' || filter === 'tasks';
  const showOffline = filter === 'all' || filter === 'offline';

  const isLoading = capturesLoading || tasksLoading;
  const isEmpty =
    (!showPendingAi || pendingCaptures.length === 0) &&
    (!showTasks || inboxTasks.length === 0) &&
    (!showOffline || filteredOfflineCaptures.length === 0);

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl
          refreshing={capturesRefetching || tasksRefetching}
          onRefresh={() => {
            void refetchCaptures();
            void refetchTasks();
          }}
          tintColor={theme.colors.accent}
        />
      }
    >
      <AnimatedEntrance delay={0}>
        <AppHeader
          eyebrow="Triage & Review"
          title="Inbox"
          subtitle="Review AI suggestions and unprocessed items before scheduling."
          rightAction={
            <AnimatedPressableScale
              accessibilityRole="button"
              accessibilityLabel="Smart Capture"
              onPress={() => router.push('/capture')}
              style={[styles.captureButton, { backgroundColor: theme.colors.accent }]}
            >
              <Sparkles size={16} color={theme.colors.accentContrast} />
              <Text style={[styles.captureButtonText, { color: theme.colors.accentContrast }]}>
                Capture
              </Text>
            </AnimatedPressableScale>
          }
        />
      </AnimatedEntrance>

      <AnimatedEntrance delay={50}>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search inbox & captures..." />
      </AnimatedEntrance>

      <View style={styles.filterRow}>
        {FILTERS.map((item) => {
          const active = filter === item.value;
          return (
            <Pressable
              key={item.value}
              onPress={() => setFilter(item.value)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? theme.colors.accent : theme.colors.surface,
                  borderColor: active ? theme.colors.accent : theme.colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterText,
                  { color: active ? theme.colors.accentContrast : theme.colors.textSecondary },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : isEmpty ? (
        <EmptyState
          title="Inbox is clear"
          description="Use Smart Capture to extract tasks from voice, text, images, or PDFs."
          actionLabel="Open Smart Capture"
          onAction={() => router.push('/capture')}
        />
      ) : (
        <View style={styles.sections}>
          {showPendingAi && pendingCaptures.length > 0 ? (
            <View style={styles.group}>
              <Text style={[styles.groupTitle, { color: theme.colors.textPrimary }]}>
                Pending AI Suggestions ({pendingCaptures.length})
              </Text>
              {pendingCaptures.map((cap, idx) => (
                <AnimatedEntrance key={cap.id} delay={Math.min(idx * 50, 200)} offsetY={10}>
                  <Card style={styles.captureCard}>
                    <View style={styles.captureTop}>
                      <StatusBadge label={`${cap.sourceType} • AI ready`} tone="crimson" dot />
                      <Text style={[styles.suggestionCount, { color: theme.colors.info }]}>
                        {cap.suggestions.length} task(s)
                      </Text>
                    </View>
                    <Text
                      numberOfLines={2}
                      style={[styles.captureSummary, { color: theme.colors.textPrimary }]}
                    >
                      {cap.summary ?? cap.rawText ?? cap.fileName ?? 'Captured item'}
                    </Text>
                    <PrimaryButton
                      label="Review & Confirm"
                      onPress={() => setReviewCapture(cap)}
                    />
                  </Card>
                </AnimatedEntrance>
              ))}
            </View>
          ) : null}

          {showOffline && filteredOfflineCaptures.length > 0 ? (
            <View style={styles.group}>
              <Text style={[styles.groupTitle, { color: theme.colors.textPrimary }]}>
                Offline Captures ({filteredOfflineCaptures.length})
              </Text>
              {filteredOfflineCaptures.map((cap) => (
                <Card key={cap.id} style={styles.captureCard}>
                  <View style={styles.captureTop}>
                    <StatusBadge label={`${cap.sourceType} • offline`} tone="warning" />
                    <Pressable onPress={() => removeOfflineCapture(cap.id)}>
                      <Text style={[styles.removeLink, { color: theme.colors.textMuted }]}>
                        Remove
                      </Text>
                    </Pressable>
                  </View>
                  <Text
                    numberOfLines={2}
                    style={[styles.captureSummary, { color: theme.colors.textPrimary }]}
                  >
                    {cap.rawText ?? cap.fileName ?? 'Saved offline capture'}
                  </Text>
                  <SecondaryButton
                    label="Open Smart Capture to Retry"
                    onPress={() => router.push('/capture')}
                  />
                </Card>
              ))}
            </View>
          ) : null}

          {showTasks && inboxTasks.length > 0 ? (
            <View style={styles.group}>
              <Text style={[styles.groupTitle, { color: theme.colors.textPrimary }]}>
                Unprocessed Tasks ({inboxTasks.length})
              </Text>
              {inboxTasks.map((task: Task, idx) => (
                <AnimatedEntrance key={task.id} delay={Math.min(idx * 45, 225)} offsetY={10}>
                  <TaskCard
                    task={task}
                    onToggle={(target) => toggleTask.mutate({ task: target })}
                    onDelete={(target) => deleteTask.mutate(target)}
                    onPress={(target) =>
                      router.push({ pathname: '/task/[id]', params: { id: target.id } })
                    }
                    disabled={toggleTask.isPending || deleteTask.isPending}
                  />
                </AnimatedEntrance>
              ))}
            </View>
          ) : null}
        </View>
      )}

      <CaptureReviewModal capture={reviewCapture} onClose={() => setReviewCapture(null)} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  captureButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.pill,
  },
  captureButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.sm,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  filterChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  filterText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.xs,
  },
  sections: {
    gap: SPACING.lg,
  },
  group: {
    gap: SPACING.sm,
  },
  groupTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.heading,
    fontSize: TYPOGRAPHY.size.md,
  },
  captureCard: {
    gap: SPACING.sm,
  },
  captureTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  suggestionCount: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.xs,
  },
  captureSummary: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.md,
    lineHeight: TYPOGRAPHY.lineHeight.md,
  },
  removeLink: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.xs,
  },
});

