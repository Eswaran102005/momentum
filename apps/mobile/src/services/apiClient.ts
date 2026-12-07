import {
  ApiErrorResponseSchema,
  type ApiErrorCode,
  type AuthSessionResponse,
  type CaptureItem,
  type CaptureListResponse,
  type CompleteRegistrationRequest,
  type ConfirmCaptureRequest,
  type ConfirmCaptureResponse,
  type CreateCaptureRequest,
  type CreateTaskRequest,
  type DashboardResponse,
  type ForgotPasswordRequest,
  type LocalAuthResponse,
  type LoginRequest,
  type PresignUploadRequest,
  type PresignUploadResponse,
  type RegisterRequest,
  type RequestRegistrationOtpRequest,
  type RequestRegistrationOtpResponse,
  type ResendRegistrationOtpRequest,
  type SessionBootstrapRequest,
  type Task,
  type TaskListResponse,
  type TaskStatus,
  type UpdateProfileRequest,
  type UpdateTaskRequest,
  type UserProfile,
  type VerifyRegistrationOtpRequest,
  type VerifyRegistrationOtpResponse,
} from '@momentum/shared';
import { File, UploadType } from 'expo-file-system';
import { Platform } from 'react-native';
import { getFirebaseAuth, isFirebaseConfigured } from './firebase';
import { tokenStorage } from './tokenStorage';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode | 'NETWORK_ERROR';

  constructor(status: number, code: ApiErrorCode | 'NETWORK_ERROR', message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  return configured || 'http://localhost:4000/api/v1';
}

async function getBearerToken(): Promise<string> {
  if (isFirebaseConfigured()) {
    const auth = getFirebaseAuth();
    const currentUser = auth?.currentUser;
    if (currentUser) {
      return currentUser.getIdToken();
    }
  }

  const localToken = await tokenStorage.getAccessToken();
  if (localToken) {
    return localToken;
  }

  throw new ApiClientError(401, 'UNAUTHORIZED', 'Please sign in to continue.');
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  options: { requireAuth?: boolean } = {}
): Promise<T> {
  const requireAuth = options.requireAuth ?? true;
  const authHeader: Record<string, string> = requireAuth
    ? { Authorization: `Bearer ${await getBearerToken()}` }
    : {};

  const baseUrl = getApiBaseUrl().replace(/\/$/, '');
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...authHeader,
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach MOMENTUM server. Verify your backend is running and EXPO_PUBLIC_API_URL is reachable.'
    );
  }

  const rawText = await response.text();
  let parsedJson: unknown = null;
  if (rawText) {
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      parsedJson = null;
    }
  }

  if (!response.ok) {
    const parsedErr = ApiErrorResponseSchema.safeParse(parsedJson);
    if (parsedErr.success) {
      throw new ApiClientError(
        response.status,
        parsedErr.data.error.code,
        parsedErr.data.error.message
      );
    }
    throw new ApiClientError(
      response.status,
      'INTERNAL_ERROR',
      `Request failed with status ${response.status}`
    );
  }

  return parsedJson as T;
}

export const apiClient = {
  register(payload: RegisterRequest): Promise<LocalAuthResponse> {
    return requestJson<LocalAuthResponse>(
      '/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { requireAuth: false }
    );
  },

  requestRegistrationOtp(
    payload: RequestRegistrationOtpRequest
  ): Promise<RequestRegistrationOtpResponse> {
    return requestJson<RequestRegistrationOtpResponse>(
      '/auth/register/request-otp',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { requireAuth: false }
    );
  },

  resendRegistrationOtp(
    payload: ResendRegistrationOtpRequest
  ): Promise<RequestRegistrationOtpResponse> {
    return requestJson<RequestRegistrationOtpResponse>(
      '/auth/resend-otp',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { requireAuth: false }
    );
  },

  verifyRegistrationOtp(
    payload: VerifyRegistrationOtpRequest
  ): Promise<VerifyRegistrationOtpResponse> {
    return requestJson<VerifyRegistrationOtpResponse>(
      '/auth/register/verify-otp',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { requireAuth: false }
    );
  },

  completeRegistration(payload: CompleteRegistrationRequest): Promise<LocalAuthResponse> {
    return requestJson<LocalAuthResponse>(
      '/auth/register/complete',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { requireAuth: false }
    );
  },

  login(payload: LoginRequest): Promise<LocalAuthResponse> {
    return requestJson<LocalAuthResponse>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { requireAuth: false }
    );
  },

  forgotPassword(payload: ForgotPasswordRequest): Promise<{ message: string }> {
    return requestJson<{ message: string }>(
      '/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { requireAuth: false }
    );
  },

  bootstrapSession(payload: SessionBootstrapRequest): Promise<AuthSessionResponse> {
    return requestJson<AuthSessionResponse>('/auth/session', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getProfile(): Promise<{ user: UserProfile }> {
    return requestJson<{ user: UserProfile }>('/me');
  },

  updateProfile(payload: UpdateProfileRequest): Promise<{ user: UserProfile }> {
    return requestJson<{ user: UserProfile }>('/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteAccount(): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>('/me', {
      method: 'DELETE',
    });
  },

  getDashboard(): Promise<DashboardResponse> {
    return requestJson<DashboardResponse>('/dashboard');
  },

  listTasks(status?: TaskStatus): Promise<TaskListResponse> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return requestJson<TaskListResponse>(`/tasks${qs}`);
  },

  createTask(payload: CreateTaskRequest): Promise<{ task: Task }> {
    return requestJson<{ task: Task }>('/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateTask(taskId: string, payload: UpdateTaskRequest): Promise<{ task: Task }> {
    return requestJson<{ task: Task }>(`/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteTask(taskId: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(`/tasks/${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
    });
  },

  presignUpload(payload: PresignUploadRequest): Promise<PresignUploadResponse> {
    return requestJson<PresignUploadResponse>('/uploads/presign', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async uploadToPresignedUrl(
    presign: PresignUploadResponse,
    fileUri: string,
    mimeType: string
  ): Promise<void> {
    const headers = {
      'Content-Type': mimeType,
      ...presign.requiredHeaders,
    };

    if (Platform.OS !== 'web') {
      const file = new File(fileUri);
      if (typeof file.exists === 'boolean' && !file.exists) {
        throw new ApiClientError(
          400,
          'VALIDATION_ERROR',
          'Selected file could not be found on this device.'
        );
      }

      let uploadResult: { status: number; body: string };
      try {
        uploadResult = await file.upload(presign.uploadUrl, {
          httpMethod: 'PUT',
          uploadType: UploadType.BINARY_CONTENT,
          headers,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'File upload failed';
        throw new ApiClientError(
          0,
          'NETWORK_ERROR',
          `Unable to upload selected file to server: ${message}`
        );
      }

      if (uploadResult.status < 200 || uploadResult.status >= 300) {
        let parsedJson: unknown = null;
        if (uploadResult.body) {
          try {
            parsedJson = JSON.parse(uploadResult.body);
          } catch {
            parsedJson = null;
          }
        }
        const parsedErr = ApiErrorResponseSchema.safeParse(parsedJson);
        if (parsedErr.success) {
          throw new ApiClientError(
            uploadResult.status,
            parsedErr.data.error.code,
            parsedErr.data.error.message
          );
        }
        throw new ApiClientError(
          uploadResult.status,
          'SERVICE_UNAVAILABLE',
          `Failed to upload file (status ${uploadResult.status}).`
        );
      }
      return;
    }

    const fileResponse = await fetch(fileUri);
    if (!fileResponse.ok) {
      throw new ApiClientError(
        fileResponse.status || 400,
        'VALIDATION_ERROR',
        'Unable to read the selected file for upload.'
      );
    }
    const blob = await fileResponse.blob();
    const putResponse = await fetch(presign.uploadUrl, {
      method: 'PUT',
      headers,
      body: blob,
    });
    if (!putResponse.ok) {
      const rawText = await putResponse.text().catch(() => '');
      let parsedJson: unknown = null;
      if (rawText) {
        try {
          parsedJson = JSON.parse(rawText);
        } catch {
          parsedJson = null;
        }
      }
      const parsedErr = ApiErrorResponseSchema.safeParse(parsedJson);
      if (parsedErr.success) {
        throw new ApiClientError(
          putResponse.status,
          parsedErr.data.error.code,
          parsedErr.data.error.message
        );
      }
      throw new ApiClientError(
        putResponse.status,
        'SERVICE_UNAVAILABLE',
        'Failed to upload file to private storage.'
      );
    }
  },

  listCaptures(): Promise<CaptureListResponse> {
    return requestJson<CaptureListResponse>('/captures');
  },

  createCapture(payload: CreateCaptureRequest): Promise<{ capture: CaptureItem }> {
    return requestJson<{ capture: CaptureItem }>('/captures', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  confirmCapture(
    captureId: string,
    payload: ConfirmCaptureRequest
  ): Promise<ConfirmCaptureResponse> {
    return requestJson<ConfirmCaptureResponse>(
      `/captures/${encodeURIComponent(captureId)}/confirm`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  discardCapture(captureId: string): Promise<{ capture: CaptureItem }> {
    return requestJson<{ capture: CaptureItem }>(
      `/captures/${encodeURIComponent(captureId)}/discard`,
      {
        method: 'POST',
      }
    );
  },
};
