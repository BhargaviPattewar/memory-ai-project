const API_BASE = import.meta.env.VITE_API_URL || '/api';

let accessToken: string | null = localStorage.getItem('memoryai_access_token');
let refreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
  if (token) {
    localStorage.setItem('memoryai_access_token', token);
  } else {
    localStorage.removeItem('memoryai_access_token');
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status: number, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function attemptRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) {
        setAccessToken(null);
        return null;
      }
      const json = await res.json();
      const newToken = json?.data?.accessToken as string | undefined;
      if (newToken) {
        setAccessToken(newToken);
        return newToken;
      }
      setAccessToken(null);
      return null;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {}
): Promise<T> {
  const { skipAuthRefresh, headers, ...rest } = options;

  const makeHeaders = (token: string | null) => {
    const h = new Headers(headers);
    if (!h.has('Content-Type') && rest.body) {
      h.set('Content-Type', 'application/json');
    }
    if (token) {
      h.set('Authorization', `Bearer ${token}`);
    }
    return h;
  };

  let res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    credentials: 'include',
    headers: makeHeaders(accessToken),
  });

  if (res.status === 401 && !skipAuthRefresh && !path.startsWith('/auth/login') && !path.startsWith('/auth/register')) {
    const refreshed = await attemptRefresh();
    if (refreshed) {
      res = await fetch(`${API_BASE}${path}`, {
        ...rest,
        credentials: 'include',
        headers: makeHeaders(refreshed),
      });
    }
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.success === false) {
    throw new ApiError(
      json?.error?.message || `Request failed (${res.status})`,
      res.status,
      json?.error?.code,
      json?.error?.details
    );
  }

  return json.data as T;
}
