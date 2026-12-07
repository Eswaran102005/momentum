import type { DashboardResponse } from '@momentum/shared';
import { useQuery } from '@tanstack/react-query';
import { apiClient, ApiClientError } from '../services/apiClient';
import { useAuth } from '../services/AuthProvider';
import { useAppStore } from '../stores/appStore';
import { flushOfflineTasksQueue } from './useTasks';

export const DASHBOARD_QUERY_KEY = ['dashboard'] as const;

export function useDashboard() {
  const { isAuthenticated } = useAuth();
  const cachedDashboard = useAppStore((s) => s.cachedDashboard);
  const setCachedDashboard = useAppStore((s) => s.setCachedDashboard);
  const setIsOffline = useAppStore((s) => s.setIsOffline);
  const setUserProfile = useAppStore((s) => s.setUserProfile);

  const query = useQuery<DashboardResponse>({
    queryKey: DASHBOARD_QUERY_KEY,
    enabled: isAuthenticated,
    queryFn: async () => {
      try {
        await flushOfflineTasksQueue();
        const data = await apiClient.getDashboard();
        setCachedDashboard(data);
        setUserProfile(data.user);
        setIsOffline(false);
        return data;
      } catch (err) {
        if (err instanceof ApiClientError && err.code === 'NETWORK_ERROR') {
          setIsOffline(true);
        }
        throw err;
      }
    },
    initialData: cachedDashboard ?? undefined,
    staleTime: 30_000,
    retry: 1,
  });

  return query;
}

