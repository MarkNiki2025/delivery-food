import { api } from '@/shared/api/api';
import { toApiError } from '@/shared/api/api-error';
import { setAccessToken, setRefreshHandler } from '@/shared/api/token-store';
import type { AuthResponse, LoginInput, PublicUser, RegisterInput } from './auth.types';
import { useAuthStore } from './model/auth.store';

const RETRY_DELAY_MS = 300;

let refreshInFlight: Promise<AuthResponse> | null = null;

async function postRefresh(): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/refresh');
  setAccessToken(data.accessToken);
  return data;
}

async function refreshWithRetry(): Promise<AuthResponse> {
  try {
    return await postRefresh();
  } catch (error) {
    if (toApiError(error).status !== 401) throw error;
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    return postRefresh();
  }
}

export function refreshSession(): Promise<AuthResponse> {
  refreshInFlight ??= refreshWithRetry().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

setRefreshHandler(async () => {
  const response = await refreshSession();
  useAuthStore.getState().setSession(response);
  return response.accessToken;
});

export async function login(input: LoginInput): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/login', input);
  setAccessToken(data.accessToken);
  return data;
}

export async function register(input: RegisterInput): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/register', input);
  setAccessToken(data.accessToken);
  return data;
}

export async function logout(): Promise<void> {
  try {
    await api.post('/auth/logout');
  } finally {
    setAccessToken(null);
  }
}

export async function getMe(): Promise<PublicUser> {
  const { data } = await api.get<PublicUser>('/auth/me');
  return data;
}
