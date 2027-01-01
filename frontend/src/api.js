import { queryClient } from './queryClient';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const _getCache = new Map();

export function getWsUrl(path) {
  if (API_BASE) {
    const wsBase = API_BASE.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
    return `${wsBase}${path}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${path}`;
}

export function getCachedData(endpoint) {
  return _getCache.get(endpoint) || null;
}

export function clearApiCache() {
  _getCache.clear();
  queryClient.clear();
}

export async function loginApi(username, password) {
  const response = await fetch(`${API_BASE}/api/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Invalid username or password');
  }

  const data = await response.json();
  localStorage.setItem('access_token', data.access);
  localStorage.setItem('refresh_token', data.refresh);
  localStorage.setItem('user', JSON.stringify(data.user));
  return data;
}

export function logoutApi() {
  clearApiCache();
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('user');
}

export function getCurrentUser() {
  const user = localStorage.getItem('user');
  return user ? JSON.parse(user) : null;
}

export async function fetchWithAuth(endpoint, options = {}) {
  let token = localStorage.getItem('access_token');
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(API_BASE.includes('ngrok') ? { 'ngrok-skip-browser-warning': 'true' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const method = (options.method || 'GET').toUpperCase();
  let response;
  try {
    response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });
  } catch (err) {
    if (err?.name === 'AbortError' || options.signal?.aborted) throw err;
    if (method === 'GET') {
      await new Promise((r) => setTimeout(r, 400));
      response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers,
      });
    } else {
      throw err;
    }
  }

  // If 401 Unauthorized, attempt refresh
  if (response.status === 401) {
    const refreshToken = localStorage.getItem('refresh_token');
    if (refreshToken) {
      const refreshResponse = await fetch(`${API_BASE}/api/token/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh: refreshToken }),
      });

      if (refreshResponse.ok) {
        const refreshData = await refreshResponse.json();
        localStorage.setItem('access_token', refreshData.access);
        headers['Authorization'] = `Bearer ${refreshData.access}`;

        // Retry initial request with new token
        response = await fetch(`${API_BASE}${endpoint}`, {
          ...options,
          headers,
        });
      } else {
        logoutApi();
        window.location.href = '/login';
        throw new Error('Session expired. Please log in again.');
      }
    } else {
      logoutApi();
      window.location.href = '/login';
    }
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    let msg = err.detail || err.error;
    if (!msg && err && typeof err === 'object') {
      const firstKey = Object.keys(err)[0];
      const firstVal = firstKey ? err[firstKey] : null;
      if (Array.isArray(firstVal) && firstVal[0]) {
        msg = String(firstVal[0]);
      } else if (typeof firstVal === 'string' && firstVal) {
        msg = firstVal;
      }
    }
    throw new Error(msg || 'Request failed');
  }

  const data = await response.json();
  if (method === 'GET') {
    _getCache.set(endpoint, data);
  } else {
    _getCache.clear();
  }
  return data;
}
