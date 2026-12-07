import { RADII, SPACING, TYPOGRAPHY } from '@momentum/shared';
import { useRouter } from 'expo-router';
import { ChevronRight, Plus, Users } from 'lucide-react-native';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '../../components/ui/AppHeader';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { AnimatedEntrance, AnimatedPressableScale } from '../../components/ui/MotionPrimitives';
import { PrimaryButton } from '../../components/ui/PrimaryButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { TextField } from '../../components/ui/TextField';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';

export default function SharedScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const userProfile = useAppStore((s) => s.userProfile);
  const sharedSpaces = useAppStore((s) => s.sharedSpaces);
  const createSharedSpace = useAppStore((s) => s.createSharedSpace);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleCreate = () => {
    if (name.trim().length < 2) {
      setError('Enter a space name (at least 2 characters).');
      return;
    }
    const created = createSharedSpace(
      name,
      description,
      userProfile?.displayName ?? 'You'
    );
    setName('');
    setDescription('');
    setError(null);
    setSheetOpen(false);
    router.push({ pathname: '/space/[id]', params: { id: created.id } });
  };

  return (
    <ScreenContainer>
      <AnimatedEntrance delay={0}>
        <AppHeader
          eyebrow="Collaboration"
          title="Shared Spaces"
          subtitle="Coordinate household, family, or project tasks together."
          rightAction={
            <AnimatedPressableScale
              accessibilityRole="button"
              accessibilityLabel="Create shared space"
              onPress={() => setSheetOpen(true)}
              style={[styles.newBtn, { backgroundColor: theme.colors.accent }]}
            >
              <Plus size={18} color={theme.colors.accentContrast} />
              <Text style={[styles.newBtnText, { color: theme.colors.accentContrast }]}>New</Text>
            </AnimatedPressableScale>
          }
        />
      </AnimatedEntrance>

      {sharedSpaces.length === 0 ? (
        <EmptyState
          icon={<Users size={22} color={theme.colors.accent} />}
          title="No shared spaces yet"
          description="Create a shared space for household chores, travel planning, or team follow-ups."
          actionLabel="Create Shared Space"
          onAction={() => setSheetOpen(true)}
        />
      ) : (
        <View style={styles.list}>
          {sharedSpaces.map((space, idx) => {
            const doneCount = space.tasks.filter((t) => t.completed).length;
            const totalCount = space.tasks.length;
            return (
              <AnimatedEntrance key={space.id} delay={Math.min(idx * 55, 220)} offsetY={12}>
                <AnimatedPressableScale
                  onPress={() =>
                    router.push({ pathname: '/space/[id]', params: { id: space.id } })
                  }
                >
                  <Card style={styles.spaceCard}>
                    <View style={styles.spaceTop}>
                      <View style={[styles.iconBox, { backgroundColor: theme.colors.surfaceCream }]}>
                        <Users size={18} color={theme.colors.accent} />
                      </View>
                      <View style={styles.spaceInfo}>
                        <Text style={[styles.spaceName, { color: theme.colors.textPrimary }]}>
                          {space.name}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[styles.spaceDesc, { color: theme.colors.textSecondary }]}
                        >
                          {space.description || `${space.members.length} member(s)`}
                        </Text>
                      </View>
                      <ChevronRight size={18} color={theme.colors.textMuted} />
                    </View>

                    <View style={styles.spaceMeta}>
                      <StatusBadge label={`${space.members.length} member`} tone="navy" />
                      <StatusBadge
                        label={`${doneCount}/${totalCount} done`}
                        tone={totalCount > 0 && doneCount === totalCount ? 'success' : 'wine'}
                      />
                    </View>
                  </Card>
                </AnimatedPressableScale>
              </AnimatedEntrance>
            );
          })}
        </View>
      )}

      <BottomSheet
        visible={sheetOpen}
        title="New Shared Space"
        onClose={() => setSheetOpen(false)}
      >
        <TextField
          label="Space Name"
          placeholder="e.g., Home & Groceries"
          value={name}
          onChangeText={setName}
          error={error ?? undefined}
          autoFocus
        />
        <TextField
          label="Description (optional)"
          placeholder="Weekly errands, bills, and repairs"
          value={description}
          onChangeText={setDescription}
        />
        <PrimaryButton label="Create Space" onPress={handleCreate} />
      </BottomSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.pill,
  },
  newBtnText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: TYPOGRAPHY.size.sm,
  },
  list: {
    gap: SPACING.sm,
  },
  spaceCard: {
    gap: SPACING.sm,
  },
  spaceTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spaceInfo: {
    flex: 1,
    gap: 2,
  },
  spaceName: {
    fontFamily: TYPOGRAPHY.fontFamily.heading,
    fontSize: TYPOGRAPHY.size.md,
  },
  spaceDesc: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.xs,
  },
  spaceMeta: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
});

