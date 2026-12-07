import type { LocalAuthResponse } from '@momentum/shared';
import { getCalendars, getLocales } from 'expo-localization';
import type { User } from 'firebase/auth';
import { onAuthStateChanged, signInWithCustomToken, signOut as firebaseSignOut } from 'firebase/auth';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiClient, ApiClientError } from '../services/apiClient';
import { getFirebaseAuth, isFirebaseConfigured } from '../services/firebase';
import { tokenStorage } from '../services/tokenStorage';
import { useAppStore } from '../stores/appStore';

interface AuthContextValue {
  authMode: 'firebase' | 'local';
  firebaseUser: User | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  sessionError: string | null;
  signInLocal: (email: string, password: string) => Promise<void>;
  signUpLocal: (displayName: string, email: string, password: string) => Promise<void>;
  establishSessionFromAuthResult: (res: LocalAuthResponse) => Promise<void>;
  refreshSession: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getDeviceLocaleAndTimezone(): { timezone: string; locale: string } {
  const calendar = getCalendars()[0];
  const locale = getLocales()[0];
  return {
    timezone: calendar?.timeZone ?? 'UTC',
    locale: locale?.languageTag ?? 'en',
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const firebaseEnabled = isFirebaseConfigured();
  const authMode: 'firebase' | 'local' = firebaseEnabled ? 'firebase' : 'local';

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [hasLocalToken, setHasLocalToken] = useState<boolean>(false);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const setUserProfile = useAppStore((s) => s.setUserProfile);
  const setIsOffline = useAppStore((s) => s.setIsOffline);
  const clearPendingRegistration = useAppStore((s) => s.clearPendingRegistration);
  const resetSessionState = useAppStore((s) => s.resetSessionState);

  const syncFirebaseSession = useCallback(
    async (user: User) => {
      try {
        setSessionError(null);
        const { timezone, locale } = getDeviceLocaleAndTimezone();
        const res = await apiClient.bootstrapSession({
          displayName: user.displayName ?? undefined,
          timezone,
          locale,
        });
        setUserProfile(res.user);
        setIsOffline(false);
      } catch (err) {
        if (err instanceof ApiClientError && err.code === 'NETWORK_ERROR') {
          setIsOffline(true);
          return;
        }
        setSessionError(
          err instanceof Error ? err.message : 'Unable to verify session with MOMENTUM server'
        );
      }
    },
    [setIsOffline, setUserProfile]
  );

  const syncLocalSession = useCallback(async () => {
    try {
      setSessionError(null);
      const token = await tokenStorage.getAccessToken();
      if (!token) {
        setHasLocalToken(false);
        resetSessionState();
        return;
      }

      setHasLocalToken(true);
      const res = await apiClient.getProfile();
      setUserProfile(res.user);
      setIsOffline(false);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NETWORK_ERROR') {
        setIsOffline(true);
        return;
      }
      if (err instanceof ApiClientError && err.status === 401) {
        await tokenStorage.clearAccessToken();
        setHasLocalToken(false);
        resetSessionState();
        return;
      }
      setSessionError(
        err instanceof Error ? err.message : 'Unable to verify session with MOMENTUM server'
      );
    }
  }, [resetSessionState, setIsOffline, setUserProfile]);

  useEffect(() => {
    if (firebaseEnabled) {
      const auth = getFirebaseAuth();
      if (!auth) {
        setIsInitializing(false);
        return;
      }

      const unsubscribe = onAuthStateChanged(auth, async (user) => {
        setFirebaseUser(user);
        if (user) {
          await syncFirebaseSession(user);
        } else {
          resetSessionState();
        }
        setIsInitializing(false);
      });

      return unsubscribe;
    }

    void syncLocalSession().finally(() => {
      setIsInitializing(false);
    });
    return undefined;
  }, [firebaseEnabled, resetSessionState, syncFirebaseSession, syncLocalSession]);

  const signInLocal = useCallback(
    async (email: string, password: string) => {
      const { timezone, locale } = getDeviceLocaleAndTimezone();
      const res = await apiClient.login({ email, password, timezone, locale });
      await tokenStorage.setAccessToken(res.accessToken);
      setUserProfile(res.user);
      setHasLocalToken(true);
      setIsOffline(false);
      setSessionError(null);
    },
    [setIsOffline, setUserProfile]
  );

  const signUpLocal = useCallback(
    async (displayName: string, email: string, password: string) => {
      const { timezone, locale } = getDeviceLocaleAndTimezone();
      const res = await apiClient.register({
        displayName,
        email,
        password,
        timezone,
        locale,
      });
      await tokenStorage.setAccessToken(res.accessToken);
      setUserProfile(res.user);
      setHasLocalToken(true);
      setIsOffline(false);
      setSessionError(null);
    },
    [setIsOffline, setUserProfile]
  );

  const establishSessionFromAuthResult = useCallback(
    async (res: LocalAuthResponse) => {
      if (res.customToken && firebaseEnabled) {
        const auth = getFirebaseAuth();
        if (auth) {
          await signInWithCustomToken(auth, res.customToken);
        }
      }
      await tokenStorage.setAccessToken(res.accessToken);
      setUserProfile(res.user);
      clearPendingRegistration();
      setHasLocalToken(true);
      setIsOffline(false);
      setSessionError(null);
    },
    [clearPendingRegistration, firebaseEnabled, setIsOffline, setUserProfile]
  );

  const refreshSession = useCallback(async () => {
    if (firebaseEnabled && firebaseUser) {
      await syncFirebaseSession(firebaseUser);
      return;
    }
    await syncLocalSession();
  }, [firebaseEnabled, firebaseUser, syncFirebaseSession, syncLocalSession]);

  const signOut = useCallback(async () => {
    if (firebaseEnabled) {
      const auth = getFirebaseAuth();
      if (auth) {
        await firebaseSignOut(auth);
      }
    }
    await tokenStorage.clearAccessToken();
    setHasLocalToken(false);
    resetSessionState();
  }, [firebaseEnabled, resetSessionState]);

  const isAuthenticated = firebaseEnabled ? Boolean(firebaseUser) : hasLocalToken;

  const value = useMemo(
    () => ({
      authMode,
      firebaseUser,
      isAuthenticated,
      isInitializing,
      sessionError,
      signInLocal,
      signUpLocal,
      establishSessionFromAuthResult,
      refreshSession,
      signOut,
    }),
    [
      authMode,
      establishSessionFromAuthResult,
      firebaseUser,
      isAuthenticated,
      isInitializing,
      refreshSession,
      sessionError,
      signInLocal,
      signOut,
      signUpLocal,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
