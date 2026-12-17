import axios, { type InternalAxiosRequestConfig } from 'axios';
import { getAccessToken, getRefreshHandler, notifySessionExpired } from './token-store';

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };

const NO_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

const apiBaseURL =
  process.env.NODE_ENV === 'development' && typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:4000`
    : process.env.NEXT_PUBLIC_API_URL;

export const api = axios.create({
  baseURL: apiBaseURL,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (typeof document !== 'undefined' && document.documentElement.lang) {
    config.headers['Accept-Language'] = document.documentElement.lang;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error) || error.response?.status !== 401 || !error.config) throw error;
    const config = error.config as RetriableConfig;
    const refresh = getRefreshHandler();
    if (config._retried || !refresh || NO_REFRESH_PATHS.some((path) => config.url?.startsWith(path))) {
      throw error;
    }
    config._retried = true;
    try {
      const token = await refresh();
      config.headers.Authorization = `Bearer ${token}`;
    } catch {
      notifySessionExpired();
      throw error;
    }
    return api(config);
  },
);
