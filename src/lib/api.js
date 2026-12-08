const TOKEN_KEY = 'sb_auth_token';
const SERVER_URL_KEY = 'sb_server_url';
export const DEFAULT_CLOUD_SERVER_URL = 'https://strikebusters-cricket-app.onrender.com';

export function isNativeApp() {
  return Boolean(
    typeof window !== 'undefined' &&
      window.Capacitor &&
      typeof window.Capacitor.isNativePlatform === 'function' &&
      window.Capacitor.isNativePlatform()
  );
}

export function normalizeServerUrl(raw) {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function getServerUrl() {
  const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(SERVER_URL_KEY) : '';
  if (saved) return normalizeServerUrl(saved);
  const envUrl = import.meta.env.VITE_API_URL || '';
  if (envUrl) return normalizeServerUrl(envUrl);
  if (isNativeApp() && typeof window !== 'undefined') {
    const origin = window.location.origin || '';
    if (origin.startsWith('capacitor://') || origin === 'http://localhost' || origin === 'https://localhost') {
      return DEFAULT_CLOUD_SERVER_URL;
    }
  }
  return '';
}

export function setServerUrl(url) {
  const normalized = normalizeServerUrl(url);
  if (normalized) {
    localStorage.setItem(SERVER_URL_KEY, normalized);
  } else {
    localStorage.removeItem(SERVER_URL_KEY);
  }
  return normalized;
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  const authToken = token !== undefined ? token : getToken();
  const headers = { 'Content-Type': 'application/json' };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const base = getServerUrl();
  if (isNativeApp() && !base) {
    throw new Error('Set your Club Server URL first (tap "Server Connection" below).');
  }

  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}
