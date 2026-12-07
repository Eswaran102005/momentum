import { Tabs } from 'expo-router';
import { CalendarDays, Home, Inbox, User, Users } from 'lucide-react-native';
import React from 'react';
import { BottomNavigation } from '../../components/navigation/BottomNavigation';
import { useAppStore } from '../../stores/appStore';

export default function TabsLayout() {
  const cachedDashboard = useAppStore((s) => s.cachedDashboard);
  const offlineTasks = useAppStore((s) => s.offlineTasks);
  const inboxCount =
    (cachedDashboard?.summary.inboxCount ?? 0) +
    offlineTasks.filter((t) => t.status === 'inbox').length;

  return (
    <Tabs
      tabBar={(props) => <BottomNavigation {...props} />}
      screenOptions={{
        headerShown: false,
        lazy: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => <Home size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="inbox"
        options={{
          title: 'Inbox',
          tabBarBadge: inboxCount > 0 ? inboxCount : undefined,
          tabBarIcon: ({ color, size }) => <Inbox size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="plan"
        options={{
          title: 'Plan',
          tabBarIcon: ({ color, size }) => <CalendarDays size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="shared"
        options={{
          title: 'Shared',
          tabBarIcon: ({ color, size }) => <Users size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => <User size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
