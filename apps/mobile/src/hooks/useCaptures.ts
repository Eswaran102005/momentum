import type {
  CaptureListResponse,
  ConfirmCaptureRequest,
  DashboardResponse,
  CreateCaptureRequest,
} from '@momentum/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../services/apiClient';
import { useAuth } from '../services/AuthProvider';
import { useAppStore } from '../stores/appStore';
import { DASHBOARD_QUERY_KEY } from './useDashboard';

export const CAPTURES_QUERY_KEY = ['captures'] as const;

export function useCaptures() {
  const { isAuthenticated } = useAuth();
  return useQuery<CaptureListResponse>({
    queryKey: CAPTURES_QUERY_KEY,
    enabled: isAuthenticated,
    queryFn: () => apiClient.listCaptures(),
    staleTime: 20_000,
  });
}

export function useAcceptAiConsent() {
  const setUserProfile = useAppStore((s) => s.setUserProfile);
  return useMutation({
    mutationFn: () => apiClient.updateProfile({ acceptAiConsent: true }),
    onSuccess: (res) => {
      setUserProfile(res.user);
    },
  });
}

export function useCreateCapture() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateCaptureRequest) => apiClient.createCapture(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: CAPTURES_QUERY_KEY });
    },
  });
}

export function useConfirmCapture() {
  const queryClient = useQueryClient();
  const setCachedDashboard = useAppStore((s) => s.setCachedDashboard);

  return useMutation({
    mutationFn: ({ captureId, payload }: { captureId: string; payload: ConfirmCaptureRequest }) =>
      apiClient.confirmCapture(captureId, payload),
    onSuccess: async ({ createdTasks }) => {
      queryClient.setQueryData<DashboardResponse>(DASHBOARD_QUERY_KEY, (prev) => {
        if (!prev) return prev;
        const todayIso = new Date().toISOString().slice(0, 10);
        const newFocus = createdTasks.filter(
          (t) => t.status === 'scheduled' && (!t.dueAt || t.dueAt.slice(0, 10) <= todayIso)
        );
        const newUpcoming = createdTasks.filter(
          (t) => t.status === 'scheduled' && t.dueAt !== null && t.dueAt.slice(0, 10) > todayIso
        );
        const newInbox = createdTasks.filter((t) => t.status === 'inbox');
        const next: DashboardResponse = {
          ...prev,
          focusTasks: [...newFocus, ...prev.focusTasks].slice(0, 10),
          upcomingTasks: [...newUpcoming, ...(prev.upcomingTasks ?? [])].slice(0, 10),
          inboxTasks: [...newInbox, ...prev.inboxTasks].slice(0, 5),
          summary: {
            ...prev.summary,
            todayCount: prev.summary.todayCount + newFocus.length,
            upcomingCount: prev.summary.upcomingCount + newUpcoming.length,
            inboxCount: prev.summary.inboxCount + newInbox.length,
          },
        };
        setCachedDashboard(next);
        return next;
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: CAPTURES_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ['tasks'] }),
        queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY }),
      ]);
    },
  });
}

export function useDiscardCapture() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (captureId: string) => apiClient.discardCapture(captureId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: CAPTURES_QUERY_KEY });
    },
  });
}

