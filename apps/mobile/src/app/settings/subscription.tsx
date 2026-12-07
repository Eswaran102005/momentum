import { SPACING, TYPOGRAPHY } from '@momentum/shared';
import { Check, ShieldCheck } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '../../components/ui/AppHeader';
import { Card } from '../../components/ui/Card';
import { AnimatedEntrance } from '../../components/ui/MotionPrimitives';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';

const INCLUDED_FEATURES = [
  'Unlimited personal tasks, timelines, and reminders',
  'Smart Capture AI extraction for text, voice memos, photos, and PDFs',
  'Offline-first local persistence and seamless cloud sync',
  'Shared collaboration spaces for household or project coordination',
  'Zero ads, zero cross-app tracking, and full in-app account deletion',
];

export default function SubscriptionScreen() {
  const { theme } = useTheme();
  const userProfile = useAppStore((s) => s.userProfile);
  const tier = userProfile?.subscriptionTier ?? 'free';

  return (
    <ScreenContainer>
      <AnimatedEntrance delay={0}>
        <AppHeader
          showBack
          eyebrow="Membership"
          title="Subscription & Plan"
          subtitle="Review your active MOMENTUM workspace plan and included capabilities."
        />
      </AnimatedEntrance>

      <AnimatedEntrance delay={60}>
        <Card
          style={[
            styles.card,
            { backgroundColor: theme.colors.surfaceCream, borderColor: theme.colors.secondaryAccent },
          ]}
        >
          <View style={styles.topRow}>
            <View style={styles.planHeader}>
              <ShieldCheck size={18} color={theme.colors.accent} />
              <Text style={[styles.planTitle, { color: theme.colors.textPrimary }]}>
                {tier === 'pro' ? 'MOMENTUM Pro' : 'MOMENTUM Standard'}
              </Text>
            </View>
            <StatusBadge label="Active" tone="burgundy" dot />
          </View>

          <Text style={[styles.summaryText, { color: theme.colors.textSecondary }]}>
            All core productivity, Smart Capture, and sync features are active on your account with
            no hidden fees or trials.
          </Text>

          {INCLUDED_FEATURES.map((feature) => (
            <View key={feature} style={styles.featureRow}>
              <Check size={16} color={theme.colors.accent} />
              <Text style={[styles.featureText, { color: theme.colors.textPrimary }]}>{feature}</Text>
            </View>
          ))}
        </Card>
      </AnimatedEntrance>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  planHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  planTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.headingBold,
    fontSize: TYPOGRAPHY.size.lg,
  },
  summaryText: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm,
    marginBottom: SPACING.xs,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  featureText: {
    fontFamily: TYPOGRAPHY.fontFamily.body,
    fontSize: TYPOGRAPHY.size.sm,
    flex: 1,
  },
});
