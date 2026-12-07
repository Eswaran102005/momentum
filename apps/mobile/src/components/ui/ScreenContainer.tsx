import { RADII, SPACING, TYPOGRAPHY } from '@momentum/shared';
import { WifiOff } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, Text, View, type RefreshControlProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme/ThemeProvider';

interface ScreenContainerProps {
  children: React.ReactNode;
  scrollable?: boolean;
  refreshControl?: React.ReactElement<RefreshControlProps>;
}

export function ScreenContainer({
  children,
  scrollable = true,
  refreshControl,
}: ScreenContainerProps) {
  const { theme } = useTheme();
  const isOffline = useAppStore((s) => s.isOffline);

  const offlineBanner = isOffline ? (
    <View
      style={[
        styles.offlineBanner,
        {
          backgroundColor: theme.colors.warningSurface,
          borderColor: theme.colors.border,
        },
      ]}
    >
      <WifiOff size={14} color={theme.colors.warning} />
      <Text style={[styles.offlineText, { color: theme.colors.warning }]}>
        Offline mode — showing saved local snapshot
      </Text>
    </View>
  ) : null;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.colors.background }]} edges={['top']}>
      {scrollable ? (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
        >
          {offlineBanner}
          {children}
        </ScrollView>
      ) : (
        <View style={styles.fixedContent}>
          {offlineBanner}
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: 112,
    gap: SPACING.md,
  },
  fixedContent: {
    flex: 1,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: 96,
    gap: SPACING.md,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  offlineText: {
    fontFamily: TYPOGRAPHY.fontFamily.bodyMedium,
    fontSize: TYPOGRAPHY.size.xs,
  },
});

