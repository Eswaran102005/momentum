import { Stack } from 'expo-router';
import React from 'react';
import { useTheme } from '../../theme/ThemeProvider';

export default function AuthLayout() {
  const { theme } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    />
  );
}

