import { RADII, SPACING, TYPOGRAPHY } from '@momentum/shared';
import type { Tabs } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';

type TabBarBuilder = NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>;
export type BottomNavigationProps = Parameters<TabBarBuilder>[0];

const BAR_HORIZONTAL_MARGIN = SPACING.md;
const BAR_INNER_PADDING = 6;

interface TabItemProps {
  label: string;
  focused: boolean;
  icon: React.ReactNode;
  activeColor: string;
  inactiveColor: string;
  badgeDotColor?: string;
  showDot?: boolean;
  onPress: () => void;
  onLongPress: () => void;
}

function TabItem({
  label,
  focused,
  icon,
  activeColor,
  inactiveColor,
  badgeDotColor,
  showDot = false,
  onPress,
  onLongPress,
}: TabItemProps) {
  const progress = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(focused ? 1 : 0, { duration: 200 });
  }, [focused, progress]);

  const iconAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -2 * progress.value },
      { scale: 1 + 0.06 * progress.value },
    ],
  }));

  const labelAnimatedStyle = useAnimatedStyle(() => ({
    opacity: 0.78 + 0.22 * progress.value,
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={focused ? { selected: true } : {}}
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.tabButton}
    >
      <Animated.View style={[styles.iconWrap, iconAnimatedStyle]}>
        {icon}
        {showDot && badgeDotColor ? (
          <View style={[styles.dot, { backgroundColor: badgeDotColor }]} />
        ) : null}
      </Animated.View>
      <Animated.Text
        numberOfLines={1}
        style={[
          styles.tabLabel,
          { color: focused ? activeColor : inactiveColor },
          labelAnimatedStyle,
        ]}
      >
        {label}
      </Animated.Text>
    </Pressable>
  );
}

export function BottomNavigation({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: BottomNavigationProps) {
  const { theme } = useTheme();
  const safeInsets = useSafeAreaInsets();
  const bottomInset = insets?.bottom ?? safeInsets.bottom;
  const [innerWidth, setInnerWidth] = useState(0);

  const tabCount = state.routes.length;
  const tabWidth = tabCount > 0 && innerWidth > 0 ? innerWidth / tabCount : 0;
  const indicatorX = useSharedValue(0);

  useEffect(() => {
    if (tabWidth > 0) {
      indicatorX.value = withSpring(state.index * tabWidth, {
        damping: 20,
        stiffness: 210,
        mass: 0.75,
      });
    }
  }, [indicatorX, state.index, tabWidth]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
  }));

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          bottom: Math.max(bottomInset, 12),
          paddingHorizontal: BAR_HORIZONTAL_MARGIN,
        },
      ]}
    >
      <View
        style={[
          styles.bar,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            shadowColor: theme.colors.textPrimary,
          },
        ]}
      >
        <View
          style={styles.innerTrack}
          onLayout={(event) => setInnerWidth(event.nativeEvent.layout.width)}
        >
          {tabWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.notchContainer,
                { width: tabWidth },
                indicatorStyle,
              ]}
            >
              <View
                style={[
                  styles.floatingPill,
                  { backgroundColor: theme.colors.accentSurface },
                ]}
              />
              <View
                style={[
                  styles.topNotch,
                  { backgroundColor: theme.colors.accent },
                ]}
              />
            </Animated.View>
          ) : null}

          {state.routes.map((route, index) => {
            const descriptor = descriptors[route.key];
            const options = descriptor?.options ?? {};
            const label =
              typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : options.title ?? route.name;

            const focused = state.index === index;

            const onPress = () => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

              if (!focused && !event.defaultPrevented) {
                navigateToTab(route.key);
              }
            };

            const onLongPress = () => {
              emitter.emit({
                type: 'tabLongPress',
                target: route.key,
              });
            };

            const icon = options.tabBarIcon
              ? options.tabBarIcon({
                  focused,
                  color: focused ? theme.colors.accent : theme.colors.textMuted,
                  size: 20,
                })
              : null;

            return (
              <TabItem
                key={route.key}
                label={label}
                focused={focused}
                icon={icon}
                activeColor={theme.colors.accent}
                inactiveColor={theme.colors.textMuted}
                badgeDotColor={theme.colors.decorativeDot}
                showDot={Boolean(options.tabBarBadge)}
                onPress={onPress}
                onLongPress={onLongPress}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  bar: {
    borderRadius: 22,
    borderWidth: 1,
    padding: BAR_INNER_PADDING,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 6,
  },
  innerTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
    height: 54,
  },
  notchContainer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingPill: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    left: 4,
    right: 4,
    borderRadius: RADII.card,
  },
  topNotch: {
    position: 'absolute',
    top: -6,
    width: 24,
    height: 3.5,
    borderRadius: RADII.pill,
  },
  tabButton: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconWrap: {
    position: 'relative',
  },
  dot: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  tabLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.bodySemiBold,
    fontSize: 11,
  },
});

