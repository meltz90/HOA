export class ApiError extends Error {
  status: number;
  data?: any;
  constructor(message: string, status: number, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

const TOKEN_KEY = 'hoa_token';
export const API_BASE = import.meta.env.VITE_API_URL ?? '/api';

// Optional callback set by AuthProvider to handle 401 errors
export let onUnauthenticated: (() => void) | null = null;

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function onUnauthenticate(callback: () => void): void {
  onUnauthenticated = callback;
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  token?: string | null;
}

export async function api<T = any>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, token } = options;
  const authToken = token === undefined ? getToken() : token;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const headers: Record<string, string> = {};
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json';
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body:
      body === undefined
        ? undefined
        : isFormData
          ? (body as FormData)
          : JSON.stringify(body),
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let data: any = null;
    try {
      data = await response.json();
      if (data?.message) message = data.message;
    } catch {
      // ignore non-JSON error bodies
    }

    // Auto-logout on 401 (unauthorized/expired token)
    if (response.status === 401) {
      setToken(null);
      if (onUnauthenticated) {
        onUnauthenticated();
      }
    }

    throw new ApiError(message, response.status, data);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export interface UploadResult {
  url: string;
  filename: string;
  size: number;
}

/** Upload a branding image using the authenticated multipart endpoint. */
export async function uploadFile(file: File): Promise<UploadResult> {
  const form = new FormData();
  form.append('file', file);

  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE}/uploads`, {
    method: 'POST',
    headers,
    body: form,
  });

  if (!response.ok) {
    let message = `Upload failed (${response.status})`;
    let data: any = null;
    try {
      data = await response.json();
      if (data?.message) message = data.message;
    } catch {
      // ignore non-JSON error bodies
    }

    // Auto-logout on 401 (unauthorized/expired token)
    if (response.status === 401) {
      setToken(null);
      if (onUnauthenticated) {
        onUnauthenticated();
      }
    }

    throw new ApiError(message, response.status, data);
  }

  return (await response.json()) as UploadResult;
}

export interface DashboardCardConfig {
  id: string;
  label: string;
  enabled: boolean;
  order: number;
}

export interface DashboardConfig {
  roleId: string;
  roleName: string;
  config: {
    cards: DashboardCardConfig[];
  };
}

/** GET all role dashboard configs (super admin only). */
export async function fetchDashboardConfigs(): Promise<DashboardConfig[]> {
  const { configs } = await api<{ configs: DashboardConfig[] }>('/dashboard-config');
  return configs;
}

/** GET a single role's config (super admin only). */
export async function fetchDashboardConfig(roleName: string): Promise<DashboardConfig> {
  return api<DashboardConfig>(`/dashboard-config/${encodeURIComponent(roleName)}`);
}

/** PUT a role's dashboard config (super admin only). */
export async function saveDashboardConfig(
  roleName: string,
  config: { cards: DashboardCardConfig[] },
): Promise<DashboardConfig> {
  return api<DashboardConfig>(`/dashboard-config/${encodeURIComponent(roleName)}`, {
    method: 'PUT',
    body: config,
  });
}

/** Fetch the dashboard config for the currently signed-in user's role. */
export async function fetchMyDashboardConfig(): Promise<DashboardConfig | null> {
  try {
    const configs = await api<DashboardConfig[]>('/dashboard-config');
    return configs.find((c) => c.roleName) ?? null;
  } catch {
    return null;
  }
}
