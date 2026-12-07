import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
} from '@expo-google-fonts/inter';
import { Manrope_600SemiBold, Manrope_700Bold } from '@expo-google-fonts/manrope';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../services/AuthProvider';
import { useAppStore } from '../stores/appStore';
import { ThemeProvider, useTheme } from '../theme/ThemeProvider';

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function NavigationGate() {
  const router = useRouter();
  const segments = useSegments();
  const { theme } = useTheme();
  const { isAuthenticated, isInitializing } = useAuth();
  const hasCompletedIntro = useAppStore((s) => s.hasCompletedIntro);
  const pendingRegistration = useAppStore((s) => s.pendingRegistration);
  const clearPendingRegistration = useAppStore((s) => s.clearPendingRegistration);
  const restoredPendingRef = useRef(false);

  useEffect(() => {
    if (isInitializing) return;

    const firstSegment = segments[0];
    const secondSegment = segments[1];
    const inOnboarding = firstSegment === '(onboarding)';
    const inAuth = firstSegment === '(auth)';

    if (!hasCompletedIntro) {
      if (!inOnboarding) {
        router.replace('/(onboarding)');
      }
      return;
    }

    if (!isAuthenticated) {
      if (pendingRegistration && !restoredPendingRef.current) {
        restoredPendingRef.current = true;
        const expiresAtMs = new Date(pendingRegistration.expiresAt).getTime();
        const withinRestoreWindow = Number.isFinite(expiresAtMs) && Date.now() - expiresAtMs < 60 * 60 * 1000;
        if (withinRestoreWindow) {
          if (secondSegment !== 'verify-email') {
            router.replace('/verify-email');
          }
          return;
        }
        clearPendingRegistration();
      }
      if (!inAuth) {
        router.replace('/(auth)/sign-in');
      }
      return;
    }

    if (inOnboarding || inAuth || !firstSegment) {
      router.replace('/(tabs)');
    }
  }, [
    clearPendingRegistration,
    hasCompletedIntro,
    isAuthenticated,
    isInitializing,
    pendingRegistration,
    router,
    segments,
  ]);

  if (isInitializing) {
    return (
      <View style={[styles.loader, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.accent} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Stack.Screen name="(onboarding)" options={{ animation: 'fade' }} />
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen
          name="capture"
          options={{ animation: 'slide_from_bottom' }}
        />
        <Stack.Screen
          name="task/new"
          options={{ animation: 'slide_from_bottom' }}
        />
        <Stack.Screen name="task/[id]" />
        <Stack.Screen name="reminder/[id]" />
        <Stack.Screen name="calendar" />
        <Stack.Screen name="space/[id]" />
        <Stack.Screen name="settings/index" />
        <Stack.Screen name="settings/notifications" />
        <Stack.Screen name="settings/privacy" />
        <Stack.Screen name="settings/subscription" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Manrope_600SemiBold,
    Manrope_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <AuthProvider>
              <NavigationGate />
            </AuthProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
