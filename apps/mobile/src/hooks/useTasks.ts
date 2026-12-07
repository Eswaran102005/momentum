import type {
  CreateTaskRequest,
  DashboardResponse,
  Task,
  TaskListResponse,
  TaskStatus,
  UpdateTaskRequest,
} from '@momentum/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, ApiClientError } from '../services/apiClient';
import { useAuth } from '../services/AuthProvider';
import { useAppStore } from '../stores/appStore';
import { DASHBOARD_QUERY_KEY } from './useDashboard';

export function tasksQueryKey(status?: TaskStatus) {
  return ['tasks', status ?? 'all'] as const;
}

export async function flushOfflineTasksQueue(): Promise<number> {
  const { offlineTasks, removeOfflineTask } = useAppStore.getState();
  if (offlineTasks.length === 0) return 0;

  let synced = 0;
  for (const item of [...offlineTasks].reverse()) {
    try {
      await apiClient.createTask({
        title: item.title,
        notes: item.notes,
        status: item.status,
        priority: item.priority,
        category: item.category,
        dueAt: item.dueAt,
        reminderAt: item.reminderAt,
        sourceType: item.sourceType,
        aiConfirmed: item.aiConfirmed,
        clientUpdatedAt: item.clientUpdatedAt,
      });
      removeOfflineTask(item.id);
      synced += 1;
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NETWORK_ERROR') {
        break;
      }
      removeOfflineTask(item.id);
    }
  }
  return synced;
}

export function useTasks(status?: TaskStatus) {
  const { isAuthenticated } = useAuth();
  const cachedTasks = useAppStore((s) => s.cachedTasks);
  const setCachedTasks = useAppStore((s) => s.setCachedTasks);
  const setIsOffline = useAppStore((s) => s.setIsOffline);

  return useQuery<TaskListResponse>({
    queryKey: tasksQueryKey(status),
    enabled: isAuthenticated,
    queryFn: async () => {
      try {
        await flushOfflineTasksQueue();
        const data = await apiClient.listTasks(status);
        if (!status) {
          setCachedTasks(data.tasks);
        }
        setIsOffline(false);
        return data;
      } catch (err) {
        if (err instanceof ApiClientError && err.code === 'NETWORK_ERROR') {
          setIsOffline(true);
        }
        throw err;
      }
    },
    initialData:
      !status && cachedTasks.length > 0
        ? { tasks: cachedTasks, total: cachedTasks.length }
        : undefined,
    staleTime: 20_000,
  });
}

export function useCreateTask() {
  const queryClient = useQueryClient();
  const setCachedDashboard = useAppStore((s) => s.setCachedDashboard);
  const addOfflineTask = useAppStore((s) => s.addOfflineTask);
  const setIsOffline = useAppStore((s) => s.setIsOffline);
  const userProfile = useAppStore((s) => s.userProfile);

  return useMutation({
    mutationFn: async (payload: CreateTaskRequest): Promise<{ task: Task; queuedOffline: boolean }> => {
      try {
        const res = await apiClient.createTask(payload);
        setIsOffline(false);
        return { task: res.task, queuedOffline: false };
      } catch (err) {
        if (err instanceof ApiClientError && err.code === 'NETWORK_ERROR') {
          setIsOffline(true);
          const now = new Date().toISOString();
          const offlineTask: Task = {
            id: `offline:${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            ownerId: userProfile?.id ?? 'offline-user',
            spaceId: null,
            title: payload.title,
            notes: payload.notes ?? null,
            status: payload.status ?? 'scheduled',
            priority: payload.priority ?? 'medium',
            category: payload.category ?? null,
            dueAt: payload.dueAt ?? null,
            reminderAt: payload.reminderAt ?? null,
            completedAt: payload.status === 'completed' ? now : null,
            sourceType: payload.sourceType ?? 'manual',
            aiConfirmed: payload.aiConfirmed ?? true,
            syncVersion: 0,
            clientUpdatedAt: now,
            createdAt: now,
            updatedAt: now,
          };
          addOfflineTask(offlineTask);
          return { task: offlineTask, queuedOffline: true };
        }
        throw err;
      }
    },
    onSuccess: async ({ task, queuedOffline }) => {
      queryClient.setQueryData<DashboardResponse>(DASHBOARD_QUERY_KEY, (prev) => {
        if (!prev) return prev;
        const nextFocus =
          task.status === 'scheduled' ? [task, ...prev.focusTasks].slice(0, 10) : prev.focusTasks;
        const nextInbox =
          task.status === 'inbox' ? [task, ...prev.inboxTasks].slice(0, 5) : prev.inboxTasks;
        const next: DashboardResponse = {
          ...prev,
          focusTasks: nextFocus,
          inboxTasks: nextInbox,
          summary: {
            ...prev.summary,
            todayCount: task.status === 'scheduled' ? prev.summary.todayCount + 1 : prev.summary.todayCount,
            inboxCount: task.status === 'inbox' ? prev.summary.inboxCount + 1 : prev.summary.inboxCount,
          },
        };
        setCachedDashboard(next);
        return next;
      });

      if (!queuedOffline) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['tasks'] }),
          queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY }),
        ]);
      }
    },
  });
}

export function useUpdateTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ taskId, patch }: { taskId: string; patch: UpdateTaskRequest }) =>
      apiClient.updateTask(taskId, patch),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['tasks'] }),
        queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY }),
      ]);
    },
  });
}

export function useToggleTaskCompletion() {
  const queryClient = useQueryClient();
  const setCachedDashboard = useAppStore((s) => s.setCachedDashboard);
  const toggleOfflineTask = useAppStore((s) => s.toggleOfflineTask);

  return useMutation({
    mutationFn: async ({ task }: { task: Task }) => {
      if (task.id.startsWith('offline:')) {
        toggleOfflineTask(task.id);
        return { task };
      }

      const nextStatus: TaskStatus = task.status === 'completed' ? 'scheduled' : 'completed';
      const patch: UpdateTaskRequest = {
        status: nextStatus,
        baseSyncVersion: task.syncVersion,
        clientUpdatedAt: new Date().toISOString(),
      };
      return apiClient.updateTask(task.id, patch);
    },
    onMutate: async ({ task }) => {
      await queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY });
      const prevDash = queryClient.getQueryData<DashboardResponse>(DASHBOARD_QUERY_KEY);
      if (prevDash && task.status !== 'completed') {
        const wasUpcoming = (prevDash.upcomingTasks ?? []).some((t) => t.id === task.id);
        const next: DashboardResponse = {
          ...prevDash,
          focusTasks: prevDash.focusTasks.filter((t) => t.id !== task.id),
          upcomingTasks: (prevDash.upcomingTasks ?? []).filter((t) => t.id !== task.id),
          inboxTasks: prevDash.inboxTasks.filter((t) => t.id !== task.id),
          summary: {
            ...prevDash.summary,
            todayCount:
              task.status === 'scheduled' && !wasUpcoming
                ? Math.max(0, prevDash.summary.todayCount - 1)
                : prevDash.summary.todayCount,
            upcomingCount: wasUpcoming
              ? Math.max(0, prevDash.summary.upcomingCount - 1)
              : prevDash.summary.upcomingCount,
            inboxCount:
              task.status === 'inbox'
                ? Math.max(0, prevDash.summary.inboxCount - 1)
                : prevDash.summary.inboxCount,
            completedTodayCount: prevDash.summary.completedTodayCount + 1,
          },
        };
        queryClient.setQueryData(DASHBOARD_QUERY_KEY, next);
        setCachedDashboard(next);
      }
      return { prevDash };
    },
    onError: (_err, _vars, context) => {
      if (context?.prevDash) {
        queryClient.setQueryData(DASHBOARD_QUERY_KEY, context.prevDash);
        setCachedDashboard(context.prevDash);
      }
    },
    onSettled: async (_data, _err, { task }) => {
      if (!task.id.startsWith('offline:')) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['tasks'] }),
          queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY }),
        ]);
      }
    },
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();
  const setCachedDashboard = useAppStore((s) => s.setCachedDashboard);
  const removeOfflineTask = useAppStore((s) => s.removeOfflineTask);

  return useMutation({
    mutationFn: async (task: Task) => {
      if (task.id.startsWith('offline:')) {
        removeOfflineTask(task.id);
        return { deleted: true };
      }
      return apiClient.deleteTask(task.id);
    },
    onMutate: async (task) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: DASHBOARD_QUERY_KEY }),
        queryClient.cancelQueries({ queryKey: ['tasks'] }),
      ]);

      const prevDash = queryClient.getQueryData<DashboardResponse>(DASHBOARD_QUERY_KEY);
      if (prevDash) {
        const wasUpcoming = (prevDash.upcomingTasks ?? []).some((t) => t.id === task.id);
        const next: DashboardResponse = {
          ...prevDash,
          focusTasks: prevDash.focusTasks.filter((t) => t.id !== task.id),
          upcomingTasks: (prevDash.upcomingTasks ?? []).filter((t) => t.id !== task.id),
          inboxTasks: prevDash.inboxTasks.filter((t) => t.id !== task.id),
          summary: {
            ...prevDash.summary,
            todayCount:
              task.status === 'scheduled' && !wasUpcoming
                ? Math.max(0, prevDash.summary.todayCount - 1)
                : prevDash.summary.todayCount,
            upcomingCount: wasUpcoming
              ? Math.max(0, prevDash.summary.upcomingCount - 1)
              : prevDash.summary.upcomingCount,
            inboxCount:
              task.status === 'inbox'
                ? Math.max(0, prevDash.summary.inboxCount - 1)
                : prevDash.summary.inboxCount,
          },
        };
        queryClient.setQueryData(DASHBOARD_QUERY_KEY, next);
        setCachedDashboard(next);
      }

      queryClient.setQueriesData<TaskListResponse>({ queryKey: ['tasks'] }, (prev) => {
        if (!prev) return prev;
        const filtered = prev.tasks.filter((t) => t.id !== task.id);
        return { tasks: filtered, total: Math.max(0, prev.total - 1) };
      });

      return { prevDash };
    },
    onError: (_err, _task, context) => {
      if (context?.prevDash) {
        queryClient.setQueryData(DASHBOARD_QUERY_KEY, context.prevDash);
        setCachedDashboard(context.prevDash);
      }
    },
    onSettled: async (_data, _err, task) => {
      if (!task.id.startsWith('offline:')) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['tasks'] }),
          queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY }),
        ]);
      }
    },
  });
}
