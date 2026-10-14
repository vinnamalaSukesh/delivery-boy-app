import { useSessionStore } from '@/store/session';
import type { RefreshTokenResponse } from '@/types/auth';

export const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://api.deliverytemplate.shop';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function rawRequest(path: string, method: string, body?: unknown, token?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept-Language': Intl.DateTimeFormat().resolvedOptions().locale || 'en',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(data?.detail || data?.message || 'Something went wrong', response.status);
  }
  return data;
}

async function refreshTokens(): Promise<string | null> {
  const { refreshToken, setTokens, logout } = useSessionStore.getState();
  if (!refreshToken) return null;
  try {
    const data: RefreshTokenResponse = await rawRequest('/auth/refresh-token', 'GET', undefined, refreshToken);
    setTokens(data.access_token, data.refresh_token);
    return data.access_token;
  } catch {
    logout();
    return null;
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  auth?: boolean;
}

export async function apiRequest<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = false } = options;
  const accessToken = useSessionStore.getState().accessToken;

  try {
    return await rawRequest(path, method, body, auth ? accessToken : undefined);
  } catch (err) {
    if (auth && err instanceof ApiError && err.status === 401) {
      const newAccessToken = await refreshTokens();
      if (newAccessToken) {
        return rawRequest(path, method, body, newAccessToken);
      }
    }
    throw err;
  }
}