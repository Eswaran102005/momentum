import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  type Auth,
  type Persistence,
} from 'firebase/auth';
import { Platform } from 'react-native';

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export function getFirebaseClientConfig(): FirebaseClientConfig {
  return {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY?.trim() ?? '',
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ?? '',
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? '',
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() ?? '',
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() ?? '',
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID?.trim() ?? '',
  };
}

export function isFirebaseConfigured(): boolean {
  const cfg = getFirebaseClientConfig();
  return Boolean(cfg.apiKey && cfg.projectId && cfg.appId);
}

let cachedAuth: Auth | null = null;

function resolveReactNativePersistence(): Persistence | undefined {
  if (Platform.OS === 'web') return undefined;
  try {
    // firebase/auth exports getReactNativePersistence in React Native metro builds
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const authModule = require('firebase/auth') as {
      getReactNativePersistence?: (storage: typeof AsyncStorage) => Persistence;
    };
    return authModule.getReactNativePersistence?.(AsyncStorage);
  } catch {
    return undefined;
  }
}

export function getFirebaseAuth(): Auth | null {
  if (!isFirebaseConfigured()) {
    return null;
  }
  if (cachedAuth) {
    return cachedAuth;
  }

  const config = getFirebaseClientConfig();
  const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(config);

  if (Platform.OS === 'web') {
    cachedAuth = getAuth(app);
    return cachedAuth;
  }

  try {
    const persistence = resolveReactNativePersistence();
    cachedAuth = persistence ? initializeAuth(app, { persistence }) : getAuth(app);
  } catch {
    cachedAuth = getAuth(app);
  }

  return cachedAuth;
}

