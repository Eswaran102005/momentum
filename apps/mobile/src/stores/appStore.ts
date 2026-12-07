import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  AllowedUploadMimeType,
  DashboardResponse,
  SmartCaptureSourceType,
  Task,
  ThemePreference,
  UserProfile,
} from '@momentum/shared';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface PendingRegistrationSession {
  email: string;
  maskedEmail: string;
  fullName: string;
  expiresAt: string;
  resendAvailableAt: string;
  verificationToken?: string | null;
  verificationTokenExpiresAt?: string | null;
}

export interface OfflinePendingCapture {
  id: string;
  sourceType: SmartCaptureSourceType;
  rawText?: string;
  localUri?: string;
  fileName?: string;
  mimeType?: AllowedUploadMimeType;
  sizeBytes?: number;
  createdAt: string;
}

export interface SharedSpaceMember {
  id: string;
  name: string;
  role: 'owner' | 'editor' | 'viewer';
}

export interface SharedSpaceTask {
  id: string;
  title: string;
  assigneeName: string;
  completed: boolean;
  createdAt: string;
}

export interface SharedSpace {
  id: string;
  name: string;
  description: string;
  members: SharedSpaceMember[];
  tasks: SharedSpaceTask[];
  createdAt: string;
}

interface AppState {
  hasCompletedIntro: boolean;
  themePreference: ThemePreference;
  userProfile: UserProfile | null;
  cachedDashboard: DashboardResponse | null;
  cachedTasks: Task[];
  offlineTasks: Task[];
  offlineCaptures: OfflinePendingCapture[];
  sharedSpaces: SharedSpace[];
  pendingRegistration: PendingRegistrationSession | null;
  isOffline: boolean;
  setHasCompletedIntro: (completed: boolean) => void;
  setThemePreference: (preference: ThemePreference) => void;
  setUserProfile: (profile: UserProfile | null) => void;
  setPendingRegistration: (pending: PendingRegistrationSession | null) => void;
  clearPendingRegistration: () => void;
  setCachedDashboard: (dashboard: DashboardResponse | null) => void;
  setCachedTasks: (tasks: Task[]) => void;
  addOfflineTask: (task: Task) => void;
  toggleOfflineTask: (taskId: string) => void;
  removeOfflineTask: (taskId: string) => void;
  addOfflineCapture: (capture: OfflinePendingCapture) => void;
  removeOfflineCapture: (captureId: string) => void;
  createSharedSpace: (name: string, description: string, ownerName: string) => SharedSpace;
  addSharedSpaceTask: (spaceId: string, title: string, assigneeName: string) => void;
  toggleSharedSpaceTask: (spaceId: string, taskId: string) => void;
  deleteSharedSpace: (spaceId: string) => void;
  setIsOffline: (offline: boolean) => void;
  resetSessionState: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      hasCompletedIntro: false,
      themePreference: 'system',
      userProfile: null,
      cachedDashboard: null,
      cachedTasks: [],
      offlineTasks: [],
      offlineCaptures: [],
      sharedSpaces: [],
      pendingRegistration: null,
      isOffline: false,
      setHasCompletedIntro: (hasCompletedIntro) => set({ hasCompletedIntro }),
      setThemePreference: (themePreference) => set({ themePreference }),
      setUserProfile: (userProfile) => set({ userProfile }),
      setPendingRegistration: (pendingRegistration) => set({ pendingRegistration }),
      clearPendingRegistration: () => set({ pendingRegistration: null }),
      setCachedDashboard: (cachedDashboard) => set({ cachedDashboard }),
      setCachedTasks: (cachedTasks) => set({ cachedTasks }),
      addOfflineTask: (task) =>
        set((state) => ({ offlineTasks: [task, ...state.offlineTasks] })),
      toggleOfflineTask: (taskId) =>
        set((state) => ({
          offlineTasks: state.offlineTasks.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  status: t.status === 'completed' ? 'scheduled' : 'completed',
                  completedAt: t.status === 'completed' ? null : new Date().toISOString(),
                }
              : t
          ),
        })),
      removeOfflineTask: (taskId) =>
        set((state) => ({
          offlineTasks: state.offlineTasks.filter((t) => t.id !== taskId),
        })),
      addOfflineCapture: (capture) =>
        set((state) => ({ offlineCaptures: [capture, ...state.offlineCaptures] })),
      removeOfflineCapture: (captureId) =>
        set((state) => ({
          offlineCaptures: state.offlineCaptures.filter((c) => c.id !== captureId),
        })),
      createSharedSpace: (name, description, ownerName) => {
        const space: SharedSpace = {
          id: `space-${Date.now()}`,
          name: name.trim(),
          description: description.trim(),
          members: [{ id: 'me', name: ownerName || 'You', role: 'owner' }],
          tasks: [],
          createdAt: new Date().toISOString(),
        };
        set((state) => ({ sharedSpaces: [space, ...state.sharedSpaces] }));
        return space;
      },
      addSharedSpaceTask: (spaceId, title, assigneeName) =>
        set((state) => ({
          sharedSpaces: state.sharedSpaces.map((s) =>
            s.id === spaceId
              ? {
                  ...s,
                  tasks: [
                    {
                      id: `stask-${Date.now()}`,
                      title: title.trim(),
                      assigneeName: assigneeName.trim() || 'You',
                      completed: false,
                      createdAt: new Date().toISOString(),
                    },
                    ...s.tasks,
                  ],
                }
              : s
          ),
        })),
      toggleSharedSpaceTask: (spaceId, taskId) =>
        set((state) => ({
          sharedSpaces: state.sharedSpaces.map((s) =>
            s.id === spaceId
              ? {
                  ...s,
                  tasks: s.tasks.map((t) =>
                    t.id === taskId ? { ...t, completed: !t.completed } : t
                  ),
                }
              : s
          ),
        })),
      deleteSharedSpace: (spaceId) =>
        set((state) => ({
          sharedSpaces: state.sharedSpaces.filter((s) => s.id !== spaceId),
        })),
      setIsOffline: (isOffline) => set({ isOffline }),
      resetSessionState: () =>
        set({
          userProfile: null,
          cachedDashboard: null,
          cachedTasks: [],
          offlineTasks: [],
          offlineCaptures: [],
          sharedSpaces: [],
          pendingRegistration: null,
        }),
    }),
    {
      name: 'momentum-app-store-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        hasCompletedIntro: state.hasCompletedIntro,
        themePreference: state.themePreference,
        userProfile: state.userProfile,
        cachedDashboard: state.cachedDashboard,
        cachedTasks: state.cachedTasks,
        offlineTasks: state.offlineTasks,
        offlineCaptures: state.offlineCaptures,
        sharedSpaces: state.sharedSpaces,
        pendingRegistration: state.pendingRegistration,
      }),
    }
  )
);
