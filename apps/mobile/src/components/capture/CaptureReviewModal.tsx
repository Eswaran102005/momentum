import {
  RADII,
  SPACING,
  TYPOGRAPHY,
  type CaptureItem,
  type TaskPriority,
} from '@momentum/shared';
import { Check, Sparkles, Trash2, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useConfirmCapture, useDiscardCapture } from '../../hooks/useCaptures';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

interface CaptureReviewModalProps {
  capture: CaptureItem | null;
  onClose: () => void;
}

interface EditableSuggestion {
  id: string;
  selected: boolean;
  title: string;
  notes: string;
  priority: TaskPriority;
  category: string;
  dueAt: string | null;
  status: 'scheduled' | 'inbox';
}

const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];

export function CaptureReviewModal({ capture, onClose }: CaptureReviewModalProps) {
  const { theme } = useTheme();
  const confirmCapture = useConfirmCapture();
  const discardCapture = useDiscardCapture();

  const [items, setItems] = useState<EditableSuggestion[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!capture) {
      setItems([]);
      setError(null);
      return;
    }

    setItems(
      capture.suggestions.map((s) => ({
        id: s.clientSuggestionId,
        selected: true,
        title: s.title,
        notes: s.notes ?? '',
        priority: s.priority,
        category: s.category ?? '',
        dueAt: s.dueAt,
        status: 'scheduled',
      }))
    );
    setError(null);
  }, [capture]);

  if (!capture) return null;

  const selectedItems = items.filter((item) => item.selected && item.title.trim().length > 0);

  const toggleItem = (id: string) => {
    setItems((prev) =>
      prev.map((row) => (row.id === id ? { ...row, selected: !row.selected } : row))
    );
  };

  const updateItem = (id: string, patch: Partial<EditableSuggestion>) => {
    setItems((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const handleConfirm = async () => {
    if (selectedItems.length === 0) {
      setError('Select at least one task with a title to confirm.');
      return;
    }

    try {
      setError(null);
      await confirmCapture.mutateAsync({
        captureId: capture.id,
        payload: {
          approvedSuggestions: selectedItems.map((item) => ({
            title: item.title.trim(),
            notes: item.notes.trim() ? item.notes.trim() : null,
            priority: item.priority,
            category: item.category.trim() ? item.category.trim() : null,
            dueAt: item.dueAt,
            reminderAt: null,
            status: item.status,
          })),
        },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save confirmed tasks.');
    }
  };

  const handleDiscard = async () => {
    try {
      await discardCapture.mutateAsync(capture.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to discard capture.');
    }
  };

  return (
    <Modal visible={Boolean(capture)} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.colors.background }]}>
        <View style={[styles.topBar, { borderBottomColor: theme.colors.border }]}>
          <View style={styles.titleRow}>
            <Sparkles size={18} color={theme.colors.accent} />
            <Text style={[styles.heading, { color: theme.colors.textPrimary }]}>
              Review Extracted Tasks
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close review"
            onPress={onClose}
            hitSlop={8}
          >
            <X size={22} color={theme.colors.textMuted} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {capture.summary ? (
            <Card elevated={false}>
              <Text style={[styles.summaryLabel, { color: theme.colors.accent }]}>
                AI Summary ({capture.sourceType})
              </Text>
              <Text style={[styles.summaryText, { color: theme.colors.textPrimary }]}>
                {capture.summary}
              </Text>
            </Card>
          ) : null}

          {items.length === 0 ? (
            <Card style={styles.emptyCard}>
              <Text style={[styles.emptyText, { color: theme.colors.textSecondary }]}>
                No separate action items were extracted automatically. You can add a task from the
                summary below or discard this capture.
              </Text>
              <Button
                label="Create Task from Summary"
                variant="secondary"
                onPress={() =>
                  setItems([
                    {
                      id: `manual-${Date.now()}`,
                      selected: true,
                      title: (capture.summary || capture.rawText || capture.fileName || 'Captured task').slice(0, 120),
                      notes: capture.rawText ?? capture.summary ?? '',
                      priority: 'medium',
                      category: '',
                      dueAt: null,
                      status: 'scheduled',
                    },
                  ])
                }
              />
            </Card>
          ) : (
            items.map((item) => (
              <Card key={item.id} style={styles.suggestionCard}>
                <View style={styles.cardHeader}>
                  <Pressable
                    onPress={() => toggleItem(item.id)}
                    style={[
                      styles.checkbox,
                      {
                        borderColor: item.selected ? theme.colors.accent : theme.colors.border,
                        backgroundColor: item.selected ? theme.colors.accent : 'transparent',
                      },
                    ]}
                  >
                    {item.selected ? (
                      <Check size={14} color={theme.colors.accentContrast} strokeWidth={2.5} />
                    ) : null}
                  </Pressable>

                  <TextInput
                    value={item.title}
                    onChangeText={(text) => updateItem(item.id, { title: text })}
                    placeholder="Task title"
                    placeholderTextColor={theme.colors.textMuted}
                    style={[styles.titleInput, { color: theme.colors.textPrimary }]}
                  />
                </View>

                <View style={styles.chipRow}>
                  {PRIORITIES.map((p) => {
                    const active = item.priority === p;
                    return (
                      <Pressable
                        key={p}
                        onPress={() => updateItem(item.id, { priority: p })}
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

                <View style={styles.chipRow}>
                  {(['scheduled', 'inbox'] as const).map((dest) => {
                    const active = item.status === dest;
                    return (
                      <Pressable
                        key={dest}
                        onPress={() => updateItem(item.id, { status: dest })}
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
                          {dest === 'scheduled' ? "Today's Focus" : 'Inbox'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </Card>
            ))
          )}

          {error ? (
            <Text style={[styles.error, { color: theme.colors.danger }]}>{error}</Text>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { borderTopColor: theme.colors.border }]}>
          <Button
            label={`Confirm & Save (${selectedItems.length})`}
            onPress={handleConfirm}
            loading={confirmCapture.isPending}
            disabled={selectedItems.length === 0}
          />
          <Button
            label="Discard Capture"
            variant="ghost"
            icon={<Trash2 size={16} color={theme.colors.textSecondary} />}
            onPress={handleDiscard}
            loading={discardCapture.isPending}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  heading: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.lg,
  },
  content: {
    padding: SPACING.md,
    gap: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  summaryLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: SPACING.xs,
  },
  summaryText: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
  },
  emptyText: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
  },
  emptyCard: {
    gap: SPACING.md,
  },
  suggestionCard: {
    gap: SPACING.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleInput: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.md,
    paddingVertical: 4,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  chip: {
    paddingHorizontal: SPACING.sm + 4,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  chipText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.xs,
    textTransform: 'capitalize',
  },
  error: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.sm,
  },
  footer: {
    padding: SPACING.md,
    borderTopWidth: 1,
    gap: SPACING.sm,
  },
});

